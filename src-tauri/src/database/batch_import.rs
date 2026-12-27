use serde::{Deserialize, Serialize};
use sqlx::{MySql, QueryBuilder, Row};
use std::collections::HashSet;
use tauri::Emitter;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportInput {
    connection_id: String,
    database: String,
    table: String,
    columns: Vec<String>,
    rows: Vec<Vec<Option<String>>>,
    job_id: String,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportProgress {
    job_id: String,
    processed: usize,
    total: usize,
}
fn ident(s: &str) -> Result<String, String> {
    if s.is_empty() || s.chars().count() > 64 || s.chars().any(char::is_control) {
        return Err("Invalid identifier".into());
    }
    Ok(format!("`{}`", s.replace('`', "``")))
}
pub async fn run(app: tauri::AppHandle, input: ImportInput) -> Result<ImportProgress, String> {
    crate::licensing::require(crate::licensing::Feature::AdvancedTransfer).await?;

    let width = input.columns.len();
    let total = input.rows.len();
    if width == 0
        || width > 512
        || total == 0
        || total > 100000
        || input.rows.iter().any(|r| r.len() != width)
    {
        return Err("Invalid import dimensions".into());
    }
    if input.columns.iter().collect::<HashSet<_>>().len() != width {
        return Err("Duplicate columns".into());
    }
    let bytes: usize = input
        .rows
        .iter()
        .flatten()
        .filter_map(|v| v.as_ref())
        .map(|v| v.len())
        .sum();
    if bytes > 5 * 1024 * 1024 {
        return Err("Import payload exceeds 5 MiB".into());
    }
    let table = format!("{}.{}", ident(&input.database)?, ident(&input.table)?);
    let cols = input
        .columns
        .iter()
        .map(|s| ident(s))
        .collect::<Result<Vec<_>, _>>()?
        .join(",");
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    conn.close_on_drop();
    let mut tx = sqlx::Connection::begin(&mut *conn)
        .await
        .map_err(|e| e.to_string())?;
    // Acquire metadata lock before checking engine; hold until transaction ends.
    sqlx::query(&format!("SELECT 1 FROM {table} LIMIT 0"))
        .execute(&mut *tx)
        .await
        .map_err(|e| e.to_string())?;
    let engine: Option<String> = sqlx::query_scalar(
        "SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?",
    )
    .bind(&input.database)
    .bind(&input.table)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| e.to_string())?
    .flatten();
    if !engine
        .as_deref()
        .is_some_and(|e| e.eq_ignore_ascii_case("InnoDB"))
    {
        return Err("Only InnoDB tables are supported".into());
    }
    let triggers:i64=sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA=? AND EVENT_OBJECT_TABLE=?").bind(&input.database).bind(&input.table).fetch_one(&mut *tx).await.map_err(|e|e.to_string())?;
    if triggers > 0 {
        return Err("Tables with visible triggers are not supported".into());
    }
    let mode: String = sqlx::query("SELECT @@SESSION.sql_mode AS mode")
        .fetch_one(&mut *tx)
        .await
        .map_err(|e| e.to_string())?
        .try_get("mode")
        .map_err(|e| e.to_string())?;
    if !mode
        .split(',')
        .any(|s| s == "STRICT_ALL_TABLES" || s == "STRICT_TRANS_TABLES")
    {
        return Err("Strict SQL mode is required to prevent silent conversion".into());
    }
    let mut processed = 0;
    let batch = 200.min(60000 / width);
    for rows in input.rows.chunks(batch) {
        let mut q = QueryBuilder::<MySql>::new(format!("INSERT INTO {table} ({cols}) "));
        q.push_values(rows, |mut b, row| {
            for v in row {
                b.push_bind(v.as_deref());
            }
        });
        match q.build().execute(&mut *tx).await {
            Ok(r) if r.rows_affected() == rows.len() as u64 => {}
            other => {
                let message = match other {
                    Err(e) => e.to_string(),
                    _ => "Unexpected affected row count".into(),
                };
                return match tx.rollback().await {
                    Ok(()) => Err(format!(
                        "Batch starting at record {} failed; rolled back: {message}",
                        processed + 1
                    )),
                    Err(e) => Err(format!(
                        "Rollback not confirmed: {e}; verify destination before retrying"
                    )),
                };
            }
        }
        processed += rows.len();
        let _ = app.emit(
            "dataforge-import-progress",
            ImportProgress {
                job_id: input.job_id.clone(),
                processed,
                total,
            },
        );
    }
    tx.commit()
        .await
        .map_err(|e| format!("Commit not confirmed: {e}; verify destination before retrying"))?;
    Ok(ImportProgress {
        job_id: input.job_id,
        processed,
        total,
    })
}
