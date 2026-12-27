use crate::database::pool;
use sqlx::Row;
use std::time::Duration;
#[derive(serde::Serialize)]
pub struct StorageRow {
    schema: String,
    name: String,
    engine: String,
    data: Option<String>,
    indexes: Option<String>,
    free: Option<String>,
    rows: Option<String>,
}
#[tauri::command]
pub async fn database_storage_analysis(
    window: tauri::WebviewWindow,
    connection_id: String,
) -> Result<Vec<StorageRow>, String> {
    if window.label() != "main" {
        return Err("Unavailable in this window.".into());
    }
    let pool = pool::get(&connection_id).await?;
    let sql = "SELECT CAST(TABLE_SCHEMA AS CHAR), CAST(TABLE_NAME AS CHAR), CAST(ENGINE AS CHAR), CAST(DATA_LENGTH AS CHAR), CAST(INDEX_LENGTH AS CHAR), CAST(DATA_FREE AS CHAR), CAST(TABLE_ROWS AS CHAR) FROM information_schema.TABLES WHERE TABLE_TYPE='BASE TABLE' AND LOWER(TABLE_SCHEMA) NOT IN ('mysql','sys','information_schema','performance_schema') ORDER BY TABLE_SCHEMA,TABLE_NAME LIMIT 10001";
    let rows = tokio::time::timeout(Duration::from_secs(20), sqlx::query(sql).fetch_all(&pool))
        .await
        .map_err(|_| "Storage inspection timed out.")?
        .map_err(|_| "Unable to inspect storage metadata.")?;
    if rows.len() > 10000 {
        return Err("More than 10,000 visible tables. Storage analysis unavailable.".into());
    }
    rows.into_iter()
        .map(|r| {
            let read = |i: usize| {
                r.try_get::<Option<String>, _>(i)
                    .map_err(|_| "Invalid storage metadata.".to_string())
            };
            Ok(StorageRow {
                schema: read(0)?.ok_or("Missing schema.")?,
                name: read(1)?.ok_or("Missing table.")?,
                engine: read(2)?.unwrap_or_default(),
                data: read(3)?,
                indexes: read(4)?,
                free: read(5)?,
                rows: read(6)?,
            })
        })
        .collect()
}
