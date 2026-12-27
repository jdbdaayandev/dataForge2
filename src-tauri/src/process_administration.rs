//! Read-only process inspection. Server privileges determine visible sessions.
use crate::database::pool;
use sqlx::Executor;
use std::time::Duration;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessRow {
    id: String,
    user: String,
    host: String,
    database: Option<String>,
    command: String,
    seconds: String,
    state: Option<String>,
    info: Option<String>,
}

#[derive(serde::Serialize)]
pub struct ProcessSnapshot {
    rows: Vec<ProcessRow>,
    truncated: bool,
    #[serde(rename = "observerId")]
    observer_id: String,
}

#[tauri::command]
pub async fn database_process_snapshot(
    window: tauri::WebviewWindow,
    connection_id: String,
) -> Result<ProcessSnapshot, String> {
    if window.label() != "main" {
        return Err("Process inspection is unavailable in this window.".into());
    }
    let pool = pool::get(&connection_id).await?;
    // Convert binary metadata explicitly; bound both row count and statement preview size.
    let sql = "SELECT CAST(ID AS CHAR), CONVERT(USER USING utf8mb4), CONVERT(HOST USING utf8mb4), CONVERT(DB USING utf8mb4), CONVERT(COMMAND USING utf8mb4), CAST(TIME AS CHAR), CONVERT(STATE USING utf8mb4), CONVERT(LEFT(INFO, 4096) USING utf8mb4) FROM information_schema.PROCESSLIST ORDER BY TIME DESC, ID LIMIT 1001";
    type Row = (
        String,
        String,
        String,
        Option<String>,
        String,
        String,
        Option<String>,
        Option<String>,
    );
    let result = tokio::time::timeout(Duration::from_secs(15), async {
        let mut conn = pool.acquire().await?;
        let observer: String = sqlx::query_scalar("SELECT CAST(CONNECTION_ID() AS CHAR)")
            .fetch_one(&mut *conn)
            .await?;
        let rows = sqlx::query_as::<_, Row>(sql).fetch_all(&mut *conn).await?;
        Ok::<_, sqlx::Error>((rows, observer))
    })
    .await;
    let (mut raw, observer_id) = match result {
        Ok(Ok(rows)) => rows,
        Ok(Err(_)) => {
            return Err(
                "Unable to inspect server processes. Check connection and server permissions."
                    .into(),
            );
        }
        Err(_) => return Err("Process inspection timed out.".into()),
    };
    let truncated = raw.len() > 1000;
    raw.truncate(1000);
    let rows = raw
        .into_iter()
        .map(
            |(id, user, host, database, command, seconds, state, info)| ProcessRow {
                id,
                user,
                host,
                database,
                command,
                seconds,
                state,
                info,
            },
        )
        .collect();
    Ok(ProcessSnapshot {
        rows,
        truncated,
        observer_id,
    })
}

fn kill_statement(id: &str, mode: &str) -> Result<String, String> {
    let id = id.parse::<u64>().map_err(|_| "Invalid session ID.")?;
    if id == 0 {
        return Err("Invalid session ID.".into());
    }
    match mode {
        "query" => Ok(format!("KILL QUERY {}", id)),
        "connection" => Ok(format!("KILL CONNECTION {}", id)),
        _ => Err("Invalid process action.".into()),
    }
}

#[tauri::command]
pub async fn database_process_kill(
    window: tauri::WebviewWindow,
    connection_id: String,
    id: String,
    mode: String,
    expected_user: String,
    expected_host: String,
    expected_command: String,
    expected_info: Option<String>,
    observer_id: String,
    confirmed: bool,
) -> Result<(), String> {
    if window.label() != "main" || !confirmed {
        return Err("Process action requires confirmation in the main window.".into());
    }
    let sql = kill_statement(&id, &mode)?;
    let target = id.parse::<u64>().map_err(|_| "Invalid session ID.")?;
    if observer_id.parse::<u64>().ok() == Some(target) {
        return Err("Cannot terminate the monitoring session.".into());
    }
    let pool = pool::get(&connection_id).await?;
    tokio::time::timeout(Duration::from_secs(15), async {
        let mut conn = pool.acquire().await.map_err(|_| "Cannot acquire database connection.")?;
        let own: u64 = sqlx::query_scalar("SELECT CONNECTION_ID()").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify current session.")?;
        if own == target { return Err("Cannot terminate the executing session.".into()); }
        type Identity = (String, String, String, Option<String>);
        let row = sqlx::query_as::<_, Identity>("SELECT CONVERT(USER USING utf8mb4), CONVERT(HOST USING utf8mb4), CONVERT(COMMAND USING utf8mb4), CONVERT(LEFT(INFO, 4096) USING utf8mb4) FROM information_schema.PROCESSLIST WHERE ID = ?")
            .bind(target).fetch_optional(&mut *conn).await.map_err(|_| "Cannot verify target session.")?.ok_or("Session is no longer visible. Refresh first.")?;
        if row.0 != expected_user || row.1 != expected_host || row.2 != expected_command || row.3 != expected_info { return Err("Session changed. Refresh and confirm again.".into()); }
        if row.0.eq_ignore_ascii_case("system user") || row.0.eq_ignore_ascii_case("event_scheduler") || row.2.to_ascii_lowercase().contains("daemon") { return Err("System sessions are protected.".into()); }
        if mode == "query" && (row.2.eq_ignore_ascii_case("sleep") || row.3.is_none()) { return Err("No running statement to stop.".into()); }
        (&mut *conn).execute(sql.as_str()).await.map(|_| ()).map_err(|_| "Process action failed. Check permissions and refresh before retrying.".to_string())
    }).await.map_err(|_| "Process action timed out; outcome unknown. Refresh before retrying.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn kill_sql() {
        assert_eq!(kill_statement("42", "query").unwrap(), "KILL QUERY 42");
        assert_eq!(
            kill_statement("42", "connection").unwrap(),
            "KILL CONNECTION 42"
        );
        assert!(kill_statement("42; DROP TABLE x", "query").is_err());
        assert!(kill_statement("0", "query").is_err());
        assert!(kill_statement("42", "other").is_err());
    }
}
