use serde::{Deserialize, Serialize};
use sqlx::Row;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInput {
    connection_id: String,
    database: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupObject {
    name: String,
    kind: String,
    engine: Option<String>,
    estimated_rows: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInventory {
    database: String,
    objects: Vec<BackupObject>,
    executable: bool,
}

pub async fn inventory(input: BackupInput) -> Result<BackupInventory, String> {
    if input.connection_id.trim().is_empty()
        || input.database.trim().is_empty()
        || input.database.chars().count() > 64
        || input.database.chars().any(char::is_control)
    {
        return Err("Invalid connection or database.".into());
    }
    let pool = super::pool::get(&input.connection_id).await?;
    let exists: i64 = sqlx::query_scalar(
        "SELECT CAST(COUNT(*) AS SIGNED) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?",
    )
    .bind(&input.database)
    .fetch_one(&pool)
    .await
    .map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("Database does not exist or is not visible to this account.".into());
    }
    let rows = sqlx::query("SELECT TABLE_NAME, TABLE_TYPE, ENGINE, CAST(TABLE_ROWS AS CHAR) AS ESTIMATED_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME LIMIT 10001")
        .bind(&input.database).fetch_all(&pool).await.map_err(|e| e.to_string())?;
    if rows.len() > 10000 {
        return Err("Inventory exceeds 10000 objects.".into());
    }
    let mut objects = Vec::with_capacity(rows.len());
    for row in rows {
        objects.push(BackupObject {
            name: row.try_get("TABLE_NAME").map_err(|e| e.to_string())?,
            kind: row.try_get("TABLE_TYPE").map_err(|e| e.to_string())?,
            engine: row.try_get("ENGINE").map_err(|e| e.to_string())?,
            estimated_rows: row.try_get("ESTIMATED_ROWS").map_err(|e| e.to_string())?,
        });
    }
    Ok(BackupInventory {
        database: input.database,
        objects,
        executable: false,
    })
}
