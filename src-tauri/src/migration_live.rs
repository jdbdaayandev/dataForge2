//! Restricted live migration: existing InnoDB tables, integer columns, insert only.
use crate::database::pool;
use serde::{Deserialize, Serialize};
use sqlx::{MySqlConnection, Row};

#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Endpoint { connection_id: String, database: String }
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct Request { source: Endpoint, target: Endpoint, source_table: String, target_table: String, columns: Vec<String>, batch_size: u32, confirmation: String }
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Outcome { status: String, confirmed_rows: u64, uncertain_commit: bool }
fn ident(s: &str) -> Result<String,String> {
    if s.is_empty() || s.chars().count()>64 || s.chars().any(char::is_control) { return Err("Invalid identifier.".into()); }
    Ok(format!("`{}`",s.replace('`',"``")))
}
fn table(e:&Endpoint,t:&str)->Result<String,String>{
    if ["mysql","sys","information_schema","performance_schema"].contains(&e.database.to_ascii_lowercase().as_str()){return Err("System schema blocked.".into());}
    Ok(format!("{}.{}",ident(&e.database)?,ident(t)?))
}
async fn metadata(c:&mut MySqlConnection,e:&Endpoint,t:&str,cols:&[String])->Result<Vec<String>,String>{
    let engine:Option<String>=sqlx::query_scalar("SELECT CAST(ENGINE AS CHAR) FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND TABLE_TYPE='BASE TABLE'").bind(&e.database).bind(t).fetch_optional(&mut *c).await.map_err(|_|"Table inspection failed.")?;
    if engine.as_deref()!=Some("InnoDB"){return Err("Only existing InnoDB tables are supported.".into());}
    let rows=sqlx::query("SELECT CAST(COLUMN_NAME AS CHAR),CAST(COLUMN_TYPE AS CHAR),CAST(DATA_TYPE AS CHAR),CAST(EXTRA AS CHAR),CAST(IS_NULLABLE AS CHAR) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION").bind(&e.database).bind(t).fetch_all(&mut *c).await.map_err(|_|"Column inspection failed.")?;
    if rows.len()!=cols.len(){return Err("All columns must be mapped in this adapter.".into());}
    let mut types=Vec::new();
    for (row,col) in rows.iter().zip(cols){
        let name:String=row.try_get(0).map_err(|_|"Invalid metadata.")?;
        let ty:String=row.try_get(1).map_err(|_|"Invalid metadata.")?;
        let base:String=row.try_get(2).map_err(|_|"Invalid metadata.")?;
        let extra:String=row.try_get(3).map_err(|_|"Invalid metadata.")?;
        if &name!=col || !["tinyint","smallint","mediumint","int","bigint"].contains(&base.as_str()) || !(extra.is_empty()||extra=="auto_increment"){return Err("Only matching ordered integer columns are supported.".into());}
        let nullable:String=row.try_get(4).map_err(|_|"Invalid metadata.")?;
        types.push(format!("{ty}|{nullable}|{extra}"));
    }
    Ok(types)
}
#[tauri::command]
pub async fn database_migration_live(window:tauri::WebviewWindow,request:Request)->Result<Outcome,String>{
    if window.label()!="main" {return Err("Unavailable in this window.".into());}
    let r=request;
    let source=table(&r.source,&r.source_table)?; let target=table(&r.target,&r.target_table)?;
    // Conservative even for distinct servers: aliases cannot bypass this restriction.
    if r.source.database.eq_ignore_ascii_case(&r.target.database) || r.confirmation!=target {return Err("Distinct database names and exact target confirmation required.".into());}
    if r.columns.is_empty()||r.columns.len()>64||r.batch_size==0||r.batch_size>1000{return Err("Invalid batch or columns.".into());}
    let cols=r.columns.iter().map(|s|ident(s)).collect::<Result<Vec<_>,_>>()?;
    let sp=pool::get(&r.source.connection_id).await?; let tp=pool::get(&r.target.connection_id).await?;
    let mut sc=sp.acquire().await.map_err(|_|"Source unavailable.")?;
    let mut tc=tp.acquire().await.map_err(|_|"Target unavailable.")?;
    // SQLx transactions roll back on drop; explicit repeatable-read for stable paging.
    sqlx::query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ").execute(&mut *sc).await.map_err(|_|"Cannot set source isolation.")?;
    use sqlx::Connection;
    let mut st=sc.begin().await.map_err(|_|"Cannot begin source transaction.")?;
    let mut dt=tc.begin().await.map_err(|_|"Cannot begin target transaction.")?;
    // Acquire metadata locks before inspecting definitions.
    for (conn,name) in [(&mut *st,&source),(&mut *dt,&target)] {
        sqlx::query(&format!("SELECT 1 FROM {name} LIMIT 0")).execute(conn).await.map_err(|_|"Cannot lock table metadata.")?;
    }
    if metadata(&mut *st,&r.source,&r.source_table,&r.columns).await?!=metadata(&mut *dt,&r.target,&r.target_table,&r.columns).await? {return Err("Column types differ.".into());}
    let triggers:i64=sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA=? AND EVENT_OBJECT_TABLE=?").bind(&r.target.database).bind(&r.target_table).fetch_one(&mut *dt).await.map_err(|_|"Cannot inspect triggers.")?;
    if triggers!=0{return Err("Target triggers are not supported.".into());}
    let mode:String=sqlx::query_scalar("SELECT CAST(@@SESSION.sql_mode AS CHAR)").fetch_one(&mut *dt).await.map_err(|_|"Cannot inspect SQL mode.")?;
    if !mode.split(',').any(|m|m=="STRICT_ALL_TABLES"||m=="STRICT_TRANS_TABLES"){return Err("Strict destination SQL mode required.".into());}
    // Reject zero or NULL in auto-increment columns rather than silently generating IDs.
    let definitions=metadata(&mut *dt,&r.target,&r.target_table,&r.columns).await?;
    for (column,definition) in cols.iter().zip(&definitions){
        if definition.ends_with("|auto_increment"){
            let invalid:i64=sqlx::query_scalar(&format!("SELECT COUNT(*) FROM {source} WHERE {column}=0 OR {column} IS NULL")).fetch_one(&mut *st).await.map_err(|_|"Cannot validate auto-increment values.")?;
            if invalid!=0{return Err("Zero or NULL auto-increment values are unsupported.".into());}
        }
    }
    let count:i64=sqlx::query_scalar(&format!("SELECT COUNT(*) FROM {source}")).fetch_one(&mut *st).await.map_err(|_|"Cannot count source.")?;
    if count>100000{return Err("Initial live adapter limited to 100,000 rows per table.".into());}
    let select=cols.iter().map(|c|format!("CAST({c} AS CHAR)")).collect::<Vec<_>>().join(",");
    let read=format!("SELECT {select} FROM {source} ORDER BY {} LIMIT ? OFFSET ?",cols.join(","));
    let insert=format!("INSERT INTO {target} ({}) VALUES ({})",cols.join(","),vec!["?";cols.len()].join(","));
    let mut n=0u64;
    while n<(count as u64){
        let rows=sqlx::query(&read).bind(r.batch_size as u64).bind(n).fetch_all(&mut *st).await.map_err(|_|"Source read failed; target transaction not committed.")?;
        if rows.is_empty(){return Err("Source snapshot incomplete.".into());}
        for row in rows {
            let mut q=sqlx::query(&insert);
            for i in 0..cols.len(){let value:Option<String>=row.try_get(i).map_err(|_|"Invalid source value.")?;q=q.bind(value);}
            let result=q.execute(&mut *dt).await.map_err(|_|"Insert failed; target transaction not committed.")?;
            if result.rows_affected()!=1{return Err("Unexpected insert outcome.".into());} n+=1;
        }
    }
    if n!=count as u64{return Err("Source count mismatch.".into());}
    st.rollback().await.map_err(|_|"Source transaction cleanup failed.")?;
    match dt.commit().await {Ok(())=>Ok(Outcome{status:"completed".into(),confirmed_rows:n,uncertain_commit:false}),Err(_)=>Ok(Outcome{status:"failed".into(),confirmed_rows:0,uncertain_commit:true})}
}
