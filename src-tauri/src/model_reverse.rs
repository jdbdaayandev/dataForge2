use crate::database::pool;
use sqlx::Row;
use std::time::Duration;
#[tauri::command]
pub async fn database_model_reverse(
    window: tauri::WebviewWindow,
    connection_id: String,
    schema: Option<String>,
) -> Result<serde_json::Value, String> {
    if window.label() != "main" {
        return Err("Unavailable in this window.".into());
    }
    let pool = pool::get(&connection_id).await?;
    tokio::time::timeout(Duration::from_secs(30), async {
 let Some(schema) = schema else {
 let rows = sqlx::query("SELECT CAST(SCHEMA_NAME AS CHAR) FROM information_schema.SCHEMATA WHERE LOWER(SCHEMA_NAME) NOT IN ('mysql','sys','information_schema','performance_schema') ORDER BY SCHEMA_NAME LIMIT 1001").fetch_all(&pool).await.map_err(|_| "Unable to list databases.")?;
 if rows.len()>1000 {return Err("Too many databases.".into());}
 let names: Result<Vec<String>,_> = rows.iter().map(|r|r.try_get(0)).collect();
 return Ok(serde_json::json!({"schemas":names.map_err(|_| "Invalid metadata.")?}));
 };
 if schema.is_empty() || schema.len()>256 || ["mysql","sys","information_schema","performance_schema"].contains(&schema.to_lowercase().as_str()) {return Err("Invalid database.".into());}
 let queries = [
 ("tables", "SELECT CAST(TABLE_NAME AS CHAR),CAST(ENGINE AS CHAR),CAST(TABLE_COMMENT AS CHAR) FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME LIMIT 501",3,500),
 ("columns", "SELECT CAST(c.TABLE_NAME AS CHAR),CAST(c.COLUMN_NAME AS CHAR),CAST(c.DATA_TYPE AS CHAR),CAST(c.COLUMN_TYPE AS CHAR),CAST(c.IS_NULLABLE AS CHAR),CAST(c.COLUMN_KEY AS CHAR),CAST(c.EXTRA AS CHAR),CAST(c.COLUMN_DEFAULT AS CHAR),CAST(c.COLUMN_COMMENT AS CHAR) FROM information_schema.COLUMNS c JOIN information_schema.TABLES t ON t.TABLE_SCHEMA=c.TABLE_SCHEMA AND t.TABLE_NAME=c.TABLE_NAME WHERE c.TABLE_SCHEMA=? AND t.TABLE_TYPE='BASE TABLE' ORDER BY c.TABLE_NAME,c.ORDINAL_POSITION LIMIT 10001",9,10000),
 ("indexes", "SELECT CAST(TABLE_NAME AS CHAR),CAST(INDEX_NAME AS CHAR),CAST(NON_UNIQUE AS CHAR),CAST(COLUMN_NAME AS CHAR),CAST(SEQ_IN_INDEX AS CHAR),CAST(SUB_PART AS CHAR),CAST(INDEX_TYPE AS CHAR),CAST(COLLATION AS CHAR) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX LIMIT 10001",8,10000),
 ("keys", "SELECT CAST(k.TABLE_NAME AS CHAR),CAST(k.CONSTRAINT_NAME AS CHAR),CAST(k.COLUMN_NAME AS CHAR),CAST(k.REFERENCED_TABLE_SCHEMA AS CHAR),CAST(k.REFERENCED_TABLE_NAME AS CHAR),CAST(k.REFERENCED_COLUMN_NAME AS CHAR),CAST(r.DELETE_RULE AS CHAR),CAST(r.UPDATE_RULE AS CHAR) FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=? AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION LIMIT 5001",8,5000)];
 let mut result=serde_json::Map::new();
 for (key,query,width,limit) in queries {
 let rows=sqlx::query(query).bind(&schema).fetch_all(&pool).await.map_err(|_| "Unable to read schema metadata.")?;
 if rows.len()>limit {return Err("Schema exceeds modeling limits.".into());}
 let mut values=Vec::new();
 for row in rows {let mut fields=Vec::new();for i in 0..width {fields.push(row.try_get::<Option<String>,_>(i).map_err(|_| "Invalid schema metadata.")?);}values.push(fields);}
 result.insert(key.into(),serde_json::json!(values));
 }
 Ok(serde_json::Value::Object(result))
 }).await.map_err(|_| "Schema inspection timed out.".to_string())?
}
