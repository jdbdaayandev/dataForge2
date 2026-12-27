use serde::Deserialize;
use sqlx::{MySql, QueryBuilder};
use std::collections::BTreeMap;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Input {
    connection_id: String,
    database: String,
    table: String,
    operations: Vec<Operation>,
}
type Values = BTreeMap<String, Option<String>>;
#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Operation {
    Insert {
        values: Values,
    },
    Update {
        key: Values,
        values: Values,
        original: Values,
    },
    Delete {
        key: Values,
        original: Values,
    },
}
fn ident(s: &str) -> Result<String, String> {
    if s.is_empty() || s.chars().count() > 64 || s.contains('\0') {
        return Err("Invalid identifier.".into());
    }
    Ok(format!("`{}`", s.replace('`', "``")))
}
fn err(e: sqlx::Error) -> String {
    e.to_string()
}
fn predicates(q: &mut QueryBuilder<'_, MySql>, values: &Values) -> Result<(), String> {
    for (i, (name, value)) in values.iter().enumerate() {
        if i > 0 {
            q.push(" AND ");
        }
        q.push(ident(name)?).push(" <=> ").push_bind(value.clone());
    }
    Ok(())
}
pub async fn save(input: Input) -> Result<(), String> {
    if input.operations.is_empty() || input.operations.len() > 1000 {
        return Err("Save between 1 and 1000 operations.".into());
    }
    let table = format!("{}.{}", ident(&input.database)?, ident(&input.table)?);
    let pool = super::pool::get(&input.connection_id).await?;
    let mut tx = pool.begin().await.map_err(err)?;
    let work:Result<(),String>=async {
        // Acquire a metadata lock before checking engine and keys.
        sqlx::query(&format!("SELECT 1 FROM {} LIMIT 0",table)).execute(&mut *tx).await.map_err(err)?;
        let engine:Option<String>=sqlx::query_scalar("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND TABLE_TYPE='BASE TABLE'")
            .bind(&input.database).bind(&input.table).fetch_optional(&mut *tx).await.map_err(err)?.flatten();
        if !engine.as_deref().is_some_and(|e|e.eq_ignore_ascii_case("InnoDB")){return Err("Only InnoDB tables support this save operation.".into());}
        let pk:Vec<String>=sqlx::query_scalar("SELECT COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND CONSTRAINT_NAME='PRIMARY'")
            .bind(&input.database).bind(&input.table).fetch_all(&mut *tx).await.map_err(err)?;
        let triggers:i64=sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA=? AND EVENT_OBJECT_TABLE=?") .bind(&input.database).bind(&input.table).fetch_one(&mut *tx).await.map_err(err)?;
        if triggers!=0{return Err("Tables with visible triggers are not supported by transactional grid save.".into());}
        for op in input.operations {
            let mut q=QueryBuilder::<MySql>::new("");
            let (key,original)=match &op {Operation::Insert{..}=>(None,None),Operation::Update{key,original,..}|Operation::Delete{key,original}=>(Some(key),Some(original))};
            if let Some(key)=key {
                if pk.is_empty() || key.len()!=pk.len() || pk.iter().any(|k|!matches!(key.get(k),Some(Some(_)))) {return Err("Primary key changed or unavailable.".into());}
                let mut lock=QueryBuilder::<MySql>::new(format!("SELECT 1 FROM {} WHERE ",table));
                predicates(&mut lock,key)?;
                if let Some(original)=original {if !original.is_empty(){lock.push(" AND ");predicates(&mut lock,original)?;}}
                lock.push(" FOR UPDATE");
                if lock.build().fetch_all(&mut *tx).await.map_err(err)?.len()!=1{return Err("Record changed or no longer exists. Save rolled back.".into());}
            }
            match &op {
                Operation::Insert{values}=>{
                    q.push(format!("INSERT INTO {} (",table));
                    for (i,k) in values.keys().enumerate(){if i>0{q.push(", ");}q.push(ident(k)?);}
                    q.push(") VALUES (");for (i,v) in values.values().enumerate(){if i>0{q.push(", ");}q.push_bind(v.clone());}q.push(")");
                },
                Operation::Update{key,values,..}=>{
                    if values.is_empty() || values.keys().any(|k|pk.contains(k)){return Err("Invalid update columns.".into());}
                    q.push(format!("UPDATE {} SET ",table));for (i,(k,v)) in values.iter().enumerate(){if i>0{q.push(", ");}q.push(ident(k)?).push(" = ").push_bind(v.clone());}q.push(" WHERE ");predicates(&mut q,key)?;
                },
                Operation::Delete{key,..}=>{q.push(format!("DELETE FROM {} WHERE ",table));predicates(&mut q,key)?;}
            }
            let n=q.build().execute(&mut *tx).await.map_err(err)?.rows_affected();
            if n>1 || (n==0 && !matches!(op,Operation::Update{..})){return Err("Unexpected affected row count.".into());}
        } Ok(())
    }.await;
    match work {
        Ok(()) => tx
            .commit()
            .await
            .map_err(|e| format!("COMMIT_UNKNOWN: {}. Verify database before retrying.", e)),
        Err(e) => {
            tx.rollback().await.map_err(|r| {
                format!("ROLLBACK_UNKNOWN: {}. Verify database before retrying.", r)
            })?;
            Err(e)
        }
    }
}
