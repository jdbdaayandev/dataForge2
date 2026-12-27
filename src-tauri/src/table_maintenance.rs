use crate::database::pool;
use sqlx::Row;
use std::time::Duration;

#[derive(serde::Serialize)]
pub struct TableInfo {
    schema: String,
    name: String,
    engine: String,
}
#[derive(serde::Deserialize)]
pub struct Target {
    schema: String,
    name: String,
}
#[derive(serde::Serialize)]
pub struct Outcome {
    table: String,
    messages: Vec<Vec<String>>,
    error: Option<String>,
}
fn identifier(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 64
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}
fn allowed_schema(s: &str) -> bool {
    identifier(s)
        && !["mysql", "sys", "information_schema", "performance_schema"]
            .contains(&s.to_ascii_lowercase().as_str())
}
fn operation(s: &str) -> Result<&'static str, String> {
    match s {
        "analyze" => Ok("ANALYZE"),
        "check" => Ok("CHECK"),
        "optimize" => Ok("OPTIMIZE"),
        "repair" => Ok("REPAIR"),
        _ => Err("Invalid maintenance operation.".into()),
    }
}
fn repairable(s: &str) -> bool {
    s.eq_ignore_ascii_case("MyISAM") || s.eq_ignore_ascii_case("Aria")
}
// Fail closed when the server does not explicitly report success.
fn reported_ok(messages: &[Vec<String>]) -> bool {
    let mut ok = false;
    for row in messages {
        if row.len() != 4 {
            return false;
        }
        if row[2].eq_ignore_ascii_case("error") || row[2].eq_ignore_ascii_case("warning") {
            return false;
        }
        if row[2].eq_ignore_ascii_case("status") {
            if !row[3].trim().eq_ignore_ascii_case("OK") {
                return false;
            }
            ok = true;
        }
    }
    ok
}
const TABLES: &str = "SELECT CAST(TABLE_SCHEMA AS CHAR), CAST(TABLE_NAME AS CHAR), CAST(ENGINE AS CHAR) FROM information_schema.TABLES WHERE TABLE_TYPE='BASE TABLE' AND LOWER(TABLE_SCHEMA) NOT IN ('mysql','sys','information_schema','performance_schema')";
#[tauri::command]
pub async fn database_maintenance_tables(
    window: tauri::WebviewWindow,
    connection_id: String,
) -> Result<Vec<TableInfo>, String> {
    if window.label() != "main" {
        return Err("Unavailable in this window.".into());
    }
    let pool = pool::get(&connection_id).await?;
    let sql = format!("{} ORDER BY TABLE_SCHEMA,TABLE_NAME LIMIT 5001", TABLES);
    let rows = tokio::time::timeout(Duration::from_secs(15), sqlx::query(&sql).fetch_all(&pool))
        .await
        .map_err(|_| "Table discovery timed out.")?
        .map_err(|_| "Unable to discover tables.")?;
    if rows.len() > 5000 {
        return Err("More than 5,000 visible tables; maintenance selection unavailable.".into());
    }
    let mut out = Vec::new();
    for row in rows {
        let schema: String = row.try_get(0).map_err(|_| "Invalid schema metadata.")?;
        let name: String = row.try_get(1).map_err(|_| "Invalid table metadata.")?;
        let engine: String = row.try_get(2).map_err(|_| "Invalid engine metadata.")?;
        if allowed_schema(&schema) && identifier(&name) {
            out.push(TableInfo {
                schema,
                name,
                engine,
            });
        }
    }
    Ok(out)
}
#[tauri::command]
pub async fn database_maintenance_run(
    window: tauri::WebviewWindow,
    connection_id: String,
    action: String,
    targets: Vec<Target>,
    confirmed: bool,
) -> Result<Vec<Outcome>, String> {
    if window.label() != "main" || !confirmed {
        return Err("Confirmation required.".into());
    }
    let verb = operation(&action)?;
    if targets.is_empty()
        || targets.len() > 20
        || targets
            .iter()
            .any(|t| !allowed_schema(&t.schema) || !identifier(&t.name))
    {
        return Err("Select 1–20 supported non-system tables.".into());
    }
    let mut seen = std::collections::HashSet::new();
    if targets
        .iter()
        .any(|t| !seen.insert((t.schema.to_ascii_lowercase(), t.name.to_ascii_lowercase())))
    {
        return Err("Duplicate targets.".into());
    }
    let pool = pool::get(&connection_id).await?;
    let mut outcomes = Vec::new();
    for t in targets {
        let table = format!("{}.{}", t.schema, t.name);
        let sql = format!("{} TABLE `{}`.`{}`", verb, t.schema, t.name);
        let result=tokio::time::timeout(Duration::from_secs(120),async {
   let mut conn=pool.acquire().await.map_err(|_|"Connection unavailable.")?;
   let engine:Option<String>=sqlx::query_scalar("SELECT CAST(ENGINE AS CHAR) FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? AND TABLE_TYPE='BASE TABLE'").bind(&t.schema).bind(&t.name).fetch_optional(&mut *conn).await.map_err(|_|"Metadata check failed.")?;
   let engine=engine.ok_or("Table no longer exists.")?;
   if verb=="REPAIR"&&!repairable(&engine){return Err("Repair is restricted to MyISAM and Aria.");}
   let rows=sqlx::query(&sql).fetch_all(&mut *conn).await.map_err(|_|"Maintenance failed; verify server state before retrying.")?;
   let mut messages=Vec::new();
   for row in rows {let mut cells=Vec::new();for i in 0..4 {let v:Option<Vec<u8>>=row.try_get(i).map_err(|_|"Unable to decode maintenance result.")?;cells.push(v.map(|v|String::from_utf8_lossy(&v).chars().take(4096).collect()).unwrap_or_default());}messages.push(cells);}
   Ok::<_,&str>(messages)
  }).await;
        match result {
            Ok(Ok(messages)) => {
                let ok = reported_ok(&messages);
                outcomes.push(Outcome {
                    table,
                    messages,
                    error: if ok {
                        None
                    } else {
                        Some(
                            "Server results require review. Remaining tables not attempted.".into(),
                        )
                    },
                });
                if !ok {
                    break;
                }
            }
            Ok(Err(e)) => {
                outcomes.push(Outcome {
                    table,
                    messages: vec![],
                    error: Some(e.into()),
                });
                break;
            }
            Err(_) => {
                outcomes.push(Outcome{table,messages:vec![],error:Some("Timed out; server operation may still be running. Remaining tables not attempted.".into())});
                break;
            }
        }
    }
    Ok(outcomes)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn guards() {
        assert!(operation("drop").is_err());
        assert!(!allowed_schema("MYSQL"));
        assert!(!identifier("a`"));
        assert!(identifier("test_table"));
        assert!(!repairable("InnoDB"));
        assert!(repairable("Aria"));
    }
}

#[cfg(test)]
mod result_guard_tests {
    use super::*;
    fn row(kind: &str, message: &str) -> Vec<String> {
        vec!["db.t".into(), "analyze".into(), kind.into(), message.into()]
    }
    #[test]
    fn requires_explicit_success() {
        assert!(reported_ok(&[row("status", "OK")]));
        assert!(reported_ok(&[
            row("note", "Recreating table"),
            row("status", "OK")
        ]));
        assert!(!reported_ok(&[]));
        assert!(!reported_ok(&[row("status", "Failed")]));
        assert!(!reported_ok(&[
            row("warning", "Review"),
            row("status", "OK")
        ]));
        assert!(!reported_ok(&[row("error", "Denied"), row("status", "OK")]));
        assert!(!reported_ok(&[vec!["invalid".into()]]));
    }
}
