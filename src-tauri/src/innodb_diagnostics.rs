//! Bounded, read-only diagnostics. Raw engine output can contain sensitive SQL.
use crate::database::pool;
use std::time::Duration;

#[derive(serde::Serialize)]
pub struct DiagnosticResult {
    columns: Vec<String>,
    rows: Vec<Vec<String>>,
    truncated: bool,
}

fn statement(view: &str) -> Result<&'static str, String> {
    match view {
        "engine" => Ok("SHOW ENGINE INNODB STATUS"),
        "transactions" => Ok(
            "SELECT CAST(trx_id AS CHAR), CAST(trx_state AS CHAR), CAST(trx_started AS CHAR), CAST(trx_mysql_thread_id AS CHAR), CAST(trx_rows_locked AS CHAR), CAST(trx_rows_modified AS CHAR), CAST(TIMESTAMPDIFF(SECOND, trx_started, NOW()) AS CHAR) FROM information_schema.INNODB_TRX ORDER BY trx_started LIMIT 1001",
        ),
        "legacy_waits" => Ok(
            "SELECT CAST(requesting_trx_id AS CHAR), CAST(blocking_trx_id AS CHAR), CAST(requested_lock_id AS CHAR), CAST(blocking_lock_id AS CHAR) FROM information_schema.INNODB_LOCK_WAITS LIMIT 1001",
        ),
        "modern_waits" => Ok(
            "SELECT CAST(REQUESTING_ENGINE_TRANSACTION_ID AS CHAR), CAST(BLOCKING_ENGINE_TRANSACTION_ID AS CHAR), CAST(REQUESTING_ENGINE_LOCK_ID AS CHAR), CAST(BLOCKING_ENGINE_LOCK_ID AS CHAR) FROM performance_schema.data_lock_waits WHERE ENGINE = 'INNODB' LIMIT 1001",
        ),
        _ => Err("Invalid diagnostics view.".into()),
    }
}

#[tauri::command]
pub async fn database_innodb_diagnostics(
    window: tauri::WebviewWindow,
    connection_id: String,
    view: String,
) -> Result<DiagnosticResult, String> {
    if window.label() != "main" {
        return Err("Diagnostics are unavailable in this window.".into());
    }
    let sql = statement(&view)?;
    let pool = pool::get(&connection_id).await?;
    let result = tokio::time::timeout(Duration::from_secs(15), async {
        let mut conn = pool.acquire().await?;
        sqlx::query(sql).fetch_all(&mut *conn).await
    })
    .await;
    let raw = match result {
        Ok(Ok(rows)) => rows,
        Ok(Err(_)) => return Err("Diagnostics unavailable. Check server version, engine and permissions (PROCESS may be required).".into()),
        Err(_) => return Err("Diagnostics request timed out.".into()),
    };
    use sqlx::Row;
    let columns: Vec<String> = match view.as_str() {
        "engine" => vec!["Type", "Name", "Status"],
        "transactions" => vec![
            "Transaction",
            "State",
            "Started",
            "Thread",
            "Rows locked",
            "Rows modified",
            "Age (s)",
        ],
        _ => vec![
            "Waiting transaction",
            "Blocking transaction",
            "Requested lock",
            "Blocking lock",
        ],
    }
    .into_iter()
    .map(str::to_owned)
    .collect();
    let mut truncated = raw.len() > 1000;
    let mut rows = Vec::new();
    for row in raw.into_iter().take(1000) {
        let mut cells = Vec::new();
        for i in 0..columns.len() {
            let value: Option<Vec<u8>> = row
                .try_get(i)
                .map_err(|_| "Unable to decode diagnostic data.".to_string())?;
            let value = value
                .map(|v| String::from_utf8_lossy(&v).into_owned())
                .unwrap_or_else(|| "—".into());
            let limit = if view == "engine" { 262144 } else { 4096 };
            let mut chars = value.chars();
            let cell: String = chars.by_ref().take(limit).collect();
            if chars.next().is_some() {
                truncated = true;
            }
            cells.push(cell);
        }
        rows.push(cells);
    }
    Ok(DiagnosticResult {
        columns,
        rows,
        truncated,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_known_views() {
        for view in ["engine", "transactions", "legacy_waits", "modern_waits"] {
            assert!(statement(view).is_ok());
        }
        assert!(statement("engine; DROP TABLE x").is_err());
    }
}
