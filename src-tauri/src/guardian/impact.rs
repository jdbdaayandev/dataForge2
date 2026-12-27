use serde::{Deserialize, Serialize};
use sqlx::Row;
use std::time::Duration;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImpactInput {
    connection_id: String,
    database: Option<String>,
    sql: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Impact {
    table: String,
    estimated_rows: Option<String>,
    scope: String,
    note: String,
}
// Only accept unquoted ASCII identifiers or simple backtick identifiers.
fn target(sql: &str) -> Option<(&str, bool)> {
    let sql = sql.trim().trim_end_matches(';').trim();
    if sql.contains(';')
        || sql.contains("/*")
        || sql.contains('#')
        || sql.contains("--")
        || sql.contains('\\')
    {
        return None;
    }
    let mut parts = sql.split_whitespace();
    let kind = parts.next()?;
    if kind.eq_ignore_ascii_case("DELETE") {
        if !parts.next()?.eq_ignore_ascii_case("FROM") {
            return None;
        }
    } else if !kind.eq_ignore_ascii_case("UPDATE") {
        return None;
    }
    let raw = parts.next()?;
    let name = if raw.starts_with('`') && raw.ends_with('`') && raw.len() > 2 {
        &raw[1..raw.len() - 1]
    } else {
        raw
    };
    if name.is_empty()
        || name.len() > 64
        || !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
    {
        return None;
    }
    let next = parts.next();
    if kind.eq_ignore_ascii_case("DELETE") {
        if next.is_none() {
            return Some((name, true));
        }
        if !next?.eq_ignore_ascii_case("WHERE") {
            return None;
        }
    } else if !next?.eq_ignore_ascii_case("SET") {
        return None;
    }
    // UPDATE may contain joins/subqueries/limits in its remainder; never claim an exact scope.
    Some((name, false))
}
#[tauri::command]
pub async fn guardian_estimate(input: ImpactInput) -> Result<Impact, String> {
    if input.sql.len() > 1024 * 1024 {
        return Err("SQL exceeds analysis limit.".into());
    }
    let db = input.database.ok_or("Select a database first.")?;
    let (table, whole) =
        target(&input.sql).ok_or("Unsupported statement shape; no estimate attempted.")?;
    let table = table.to_owned();
    let pool = crate::database::pool::get(&input.connection_id).await?;
    let row=tokio::time::timeout(Duration::from_secs(5),sqlx::query("SELECT CAST(TABLE_ROWS AS CHAR) AS row_estimate FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA = BINARY ? AND BINARY TABLE_NAME = BINARY ? AND TABLE_TYPE = 'BASE TABLE'").bind(&db).bind(&table).fetch_optional(&pool)).await.map_err(|_| "Metadata estimate timed out.")?.map_err(|e| e.to_string())?.ok_or("Base table metadata unavailable.")?;
    let estimate: Option<String> = row.try_get("row_estimate").map_err(|e| e.to_string())?;
    Ok(Impact {
        table,
        estimated_rows: if whole { estimate.clone() } else { None },
        scope: if whole {
            "Whole table".into()
        } else {
            "Predicate impact unknown".into()
        },
        note: format!(
            "Table metadata estimates {} total rows. This may be stale or inaccurate; not an exact count or upper bound. Triggers and cascades are excluded.",
            estimate.as_deref().unwrap_or("an unknown number of")
        ),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shapes() {
        assert_eq!(target("DELETE FROM `tbl_user`;"), Some(("tbl_user", true)));
        assert_eq!(
            target("UPDATE tbl_user SET email='x' WHERE id=1"),
            Some(("tbl_user", false))
        );
        assert!(target("DELETE FROM a.b").is_none());
        assert!(target("DELETE FROM t; DROP TABLE t").is_none());
    }
}
