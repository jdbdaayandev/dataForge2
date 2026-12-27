//! Read-only global and session configuration inspection.
use crate::database::pool;
use std::time::Duration;

#[derive(serde::Serialize)]
pub struct VariableRow {
    name: String,
    value: String,
}

fn statement(scope: &str) -> Result<&'static str, String> {
    match scope {
        "global" => Ok("SHOW GLOBAL VARIABLES"),
        "session" => Ok("SHOW SESSION VARIABLES"),
        _ => Err("Invalid variable scope.".into()),
    }
}

#[tauri::command]
pub async fn database_server_variables(
    window: tauri::WebviewWindow,
    connection_id: String,
    scope: String,
) -> Result<Vec<VariableRow>, String> {
    if window.label() != "main" {
        return Err("Server configuration is unavailable in this window.".into());
    }
    let sql = statement(&scope)?;
    let pool = pool::get(&connection_id).await?;
    let result = tokio::time::timeout(Duration::from_secs(15), async {
        let mut conn = pool.acquire().await?;
        sqlx::query_as::<_, (Vec<u8>, Vec<u8>)>(sql)
            .fetch_all(&mut *conn)
            .await
    })
    .await;
    let rows = match result {
        Ok(Ok(rows)) => rows,
        Ok(Err(_)) => {
            return Err(
                "Unable to read server variables. Check connection and permissions.".into(),
            );
        }
        Err(_) => return Err("Server variable inspection timed out.".into()),
    };
    Ok(rows
        .into_iter()
        .map(|(name, value)| VariableRow {
            name: String::from_utf8_lossy(&name).into_owned(),
            value: String::from_utf8_lossy(&value).into_owned(),
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scope_allowlist() {
        assert_eq!(statement("global").unwrap(), "SHOW GLOBAL VARIABLES");
        assert_eq!(statement("session").unwrap(), "SHOW SESSION VARIABLES");
        assert!(statement("global; SET GLOBAL x=1").is_err());
    }
}
