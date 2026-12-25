use futures_util::TryStreamExt;
use serde::{Deserialize, Serialize};
use sqlx::{Column, Either, Executor, Row, TypeInfo, ValueRef};
use std::time::Instant;
use super::pool;

const MAX_ROWS: usize = 1000;
const RESULT_LIMITS: [usize; 7] = [100, 500, 1000, 5000, 10000, 50000, 100000];
const LARGE_RESULT_BYTES: usize = 96 * 1024 * 1024;

fn result_cap(value: Option<usize>) -> Result<usize, String> {
    let cap = value.unwrap_or(MAX_ROWS);
    if RESULT_LIMITS.contains(&cap) { Ok(cap) } else { Err("Invalid query result cap.".into()) }
}
const MAX_BYTES: usize = 8 * 1024 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryInput {
    pub connection_id: String,
    pub database: Option<String>,
    pub sql: String,
    pub page: Option<u32>,
    pub limit: Option<usize>,
    pub result_limit: Option<usize>,
    pub count: Option<bool>,
    pub request_id: Option<String>,
    pub timeout_seconds: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
#[derive(Clone)]
pub struct QueryColumn { name: String, data_type: String }

#[derive(Serialize)]
#[serde(tag = "kind", content = "value", rename_all = "camelCase")]
enum Cell { Null, Text(String), Hex(String) }

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryOutput {
    columns: Vec<QueryColumn>,
    rows: Vec<Vec<Cell>>,
    affected_rows: String,
    last_insert_id: String,
    elapsed_ms: u64,
    truncated: bool,
    page: Option<u32>,
    limit: Option<usize>,
    total: Option<u64>,
    has_next: bool,
    streamed_rows: usize,
}

fn single_statement(sql: &str) -> Result<&str, String> {
    let sql = sql.trim();
    let sql = sql.strip_suffix(';').unwrap_or(sql).trim_end();
    if sql.is_empty() || sql.len() > 1024 * 1024 || sql.contains(';') || sql.contains('\0') {
        return Err("Enter one SQL statement (maximum 1 MiB). Embedded semicolons are not supported yet.".into());
    }
    Ok(sql)
}

// Deliberately narrow grammar: no expressions, comments, functions or clauses
// other than ORDER BY. Arbitrary SQL is never automatically replayed.
fn pageable(sql: &str) -> bool {
    let tokens: Vec<&str> = sql.split_whitespace().collect();
    fn ident(s: &str) -> bool {
        !s.is_empty() && s.split('.').all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_') && !p.as_bytes()[0].is_ascii_digit())
    }
    fn list(s: &str) -> bool { s.split(',').all(|v| ident(v.trim())) }
    if tokens.first().map(|v| v.eq_ignore_ascii_case("SELECT")) != Some(true) { return false; }
    let Some(from) = tokens.iter().position(|v| v.eq_ignore_ascii_case("FROM")) else { return false; };
    if from < 2 || tokens.len() <= from+1 { return false; }
    let cols = tokens[1..from].join(" ");
    if !(cols == "*" || list(&cols)) || !ident(tokens[from+1]) { return false; }
    let tail = &tokens[from+2..];
    if tail.is_empty() { return true; }
    if tail.len()<3 || !tail[0].eq_ignore_ascii_case("ORDER") || !tail[1].eq_ignore_ascii_case("BY") { return false; }
    tail[2..].join(" ").split(',').all(|v| {
        let t: Vec<_> = v.split_whitespace().collect();
        (t.len()==1 || (t.len()==2 && (t[1].eq_ignore_ascii_case("ASC") || t[1].eq_ignore_ascii_case("DESC")))) && ident(t[0])
    })
}

fn quote_schema(name: &str) -> Result<String, String> {
    if name.is_empty() || name.chars().count() > 64 || name.contains('\0') {
        return Err("Invalid database name.".into());
    }
    Ok(format!("`{}`", name.replace('`', "``")))
}

fn query_error(error: sqlx::Error) -> String {
    match error {
        sqlx::Error::Database(db) => {
            let number = db.try_downcast_ref::<sqlx::mysql::MySqlDatabaseError>().map(|e| e.number());
            serde_json::json!({"kind":"database", "number":number, "sqlState":db.code().as_deref(), "message":db.message()}).to_string()
        }
        sqlx::Error::PoolTimedOut => serde_json::json!({"kind":"connection", "message":"Timed out waiting for a database connection."}).to_string(),
        sqlx::Error::PoolClosed => serde_json::json!({"kind":"connection", "message":"The connection pool is closed."}).to_string(),
        sqlx::Error::Io(_) => serde_json::json!({"kind":"connection", "message":"Database communication failed."}).to_string(),
        _ => "Query failed. Check the connection and supported data types.".into(),
    }
}

// Cancellation drops the execution future and its dedicated close-on-drop session.
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use tokio::sync::oneshot;
static RUNS: OnceLock<Mutex<HashMap<String, oneshot::Sender<()>>>> = OnceLock::new();
fn runs() -> &'static Mutex<HashMap<String, oneshot::Sender<()>>> { RUNS.get_or_init(|| Mutex::new(HashMap::new())) }
struct RunGuard(String);
impl Drop for RunGuard { fn drop(&mut self) { if let Ok(mut map) = runs().lock() { map.remove(&self.0); } } }
pub fn cancel(id: String) -> Result<bool, String> {
    let mut map = runs().lock().map_err(|_| "Cancellation registry unavailable.")?;
    // Keep the entry reserved until the original execution has finished.
    if let Some(sender) = map.get_mut(&id) {
        let (replacement, _) = oneshot::channel();
        return Ok(std::mem::replace(sender, replacement).send(()).is_ok());
    }
    Ok(false)
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryBatch {
    columns: Vec<QueryColumn>,
    rows: Vec<Vec<Cell>>,
    offset: usize,
}

fn flush_batch(output: &mut QueryOutput, channel: &tauri::ipc::Channel<QueryBatch>) -> Result<(), String> {
    if output.rows.is_empty() { return Ok(()); }
    let rows = std::mem::take(&mut output.rows);
    let count = rows.len();
    channel.send(QueryBatch { columns: output.columns.clone(), rows, offset: output.streamed_rows })
        .map_err(|_| "Query result delivery failed; partial results discarded.".to_string())?;
    output.streamed_rows += count;
    Ok(())
}

pub async fn execute(input: QueryInput) -> Result<QueryOutput, String> {
    execute_with_channel(input, None).await
}
pub async fn execute_with_channel(input: QueryInput, channel: Option<tauri::ipc::Channel<QueryBatch>>) -> Result<QueryOutput, String> {
    let seconds = input.timeout_seconds.unwrap_or(60).clamp(1, 3600);
    let duration = std::time::Duration::from_secs(seconds);
    let timeout_error = || serde_json::json!({"kind":"timeout","message":"Query timed out. Server-side effects may already have occurred; verify before retrying."}).to_string();
    let Some(id) = input.request_id.clone() else { return tokio::time::timeout(duration, execute_inner(input, channel)).await.map_err(|_| timeout_error())?; };
    if id.is_empty() || id.len() > 128 { return Err("Invalid request ID.".into()); }
    let (tx, rx) = oneshot::channel();
    {
        let mut map = runs().lock().map_err(|_| "Cancellation registry unavailable.")?;
        if map.contains_key(&id) { return Err("Duplicate request ID.".into()); }
        map.insert(id.clone(), tx);
    }
    let _guard = RunGuard(id);
    tokio::select! {
        biased;
        _ = rx => Err(serde_json::json!({"kind":"cancelled","message":"Query stopped locally. Server-side effects may already have occurred; verify before retrying."}).to_string()),
        result = tokio::time::timeout(duration, execute_inner(input, channel)) => result.map_err(|_| timeout_error())?,
    }
}

async fn execute_inner(input: QueryInput, channel: Option<tauri::ipc::Channel<QueryBatch>>) -> Result<QueryOutput, String> {
    let sql = single_statement(&input.sql)?;
    let paging = input.page.is_some() && pageable(sql);
    if input.page.unwrap_or(1) > 1 && !paging { return Err("This statement cannot be safely paginated.".into()); }
    let page = input.page.unwrap_or(1).max(1);
    let limit = input.limit.unwrap_or(MAX_ROWS);
    if ![100,500,1000].contains(&limit) { return Err("Invalid page limit.".into()); }
    let cap = result_cap(input.result_limit)?;
    let byte_budget = if !paging && cap > MAX_ROWS { LARGE_RESULT_BYTES } else { MAX_BYTES };
    let offset = u64::from(page-1) * limit as u64;
    let paged_sql = format!("{sql} LIMIT {} OFFSET {offset}", limit+1);
    let schema = input.database.as_deref().map(quote_schema).transpose()?;
    let started = Instant::now();
    let pool = pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(query_error)?;
    // Never return a session changed by arbitrary SQL or USE to the shared pool.
    conn.close_on_drop();
    if let Some(schema) = schema {
        let use_sql = format!("USE {schema}");
        (&mut *conn).execute(use_sql.as_str()).await.map_err(query_error)?;
    }
    let total = if paging && input.count.unwrap_or(false) {
        let count_sql = format!("SELECT COUNT(*) FROM ({sql}) AS df_count");
        let row = (&mut *conn).fetch_one(count_sql.as_str()).await.map_err(query_error)?;
        Some(row.try_get::<u64,_>(0).map_err(query_error)?)
    } else { None };
    let mut output = QueryOutput { columns: vec![], rows: vec![], affected_rows: "0".into(), last_insert_id: "0".into(), elapsed_ms: 0, truncated: false, page: paging.then_some(page), limit: paging.then_some(limit), total, has_next: false, streamed_rows: 0 };
    let mut bytes = 0usize;
    let mut batch_start_bytes = 0usize;
    // Text protocol preserves decimal and large integer values without JS rounding.
    let mut stream = (&mut *conn).fetch_many(if paging { paged_sql.as_str() } else { sql });
    while let Some(item) = stream.try_next().await.map_err(query_error)? {
        match item {
            Either::Left(result) => {
                output.affected_rows = result.rows_affected().to_string();
                output.last_insert_id = result.last_insert_id().to_string();
            }
            Either::Right(row) => {
                if output.columns.is_empty() {
                    output.columns = row.columns().iter().map(|c| QueryColumn { name: c.name().into(), data_type: c.type_info().name().into() }).collect();
                }
                if output.streamed_rows + output.rows.len() >= if paging { limit } else { cap } { if paging { output.has_next = true; } else { output.truncated = true; } break; }
                // Account for cell/container overhead as well as worst-case JSON escaping.
                bytes = bytes.saturating_add(32).saturating_add(row.len().saturating_mul(48));
                if bytes > byte_budget { output.truncated = true; break; }
                let mut cells = Vec::with_capacity(row.len());
                for i in 0..row.len() {
                    let raw = row.try_get_raw(i).map_err(query_error)?;
                    if raw.is_null() { cells.push(Cell::Null); continue; }
                    let data: Vec<u8> = row.try_get_unchecked(i).map_err(query_error)?;
                    bytes = bytes.saturating_add(data.len().saturating_mul(6));
                    if bytes > byte_budget { break; }
                    let kind = row.columns()[i].type_info().name();
                    let binary = kind.contains("BINARY") || kind.contains("BLOB") || kind == "BIT" || kind == "GEOMETRY";
                    if !binary {
                        if let Ok(text) = std::str::from_utf8(&data) { cells.push(Cell::Text(text.into())); continue; }
                    }
                    let mut hex = String::with_capacity(data.len().saturating_mul(2));
                    use std::fmt::Write;
                    for b in data { let _ = write!(&mut hex, "{b:02X}"); }
                    cells.push(Cell::Hex(hex));
                }
                if bytes > byte_budget { output.truncated = true; break; }
                output.rows.push(cells);
                if let Some(channel) = channel.as_ref() {
                    let (batch_rows, batch_bytes) = if output.streamed_rows == 0 { (256, 512 * 1024) } else { (2048, 2 * 1024 * 1024) };
                    if output.rows.len() >= batch_rows || bytes.saturating_sub(batch_start_bytes) >= batch_bytes {
                        flush_batch(&mut output, channel)?;
                        batch_start_bytes = bytes;
                        tokio::task::yield_now().await;
                    }
                }
            }
        }
    }
    drop(stream);
    if let Some(channel) = channel.as_ref() { flush_batch(&mut output, channel)?; }
    output.elapsed_ms = started.elapsed().as_millis() as u64;
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn validates_result_cap() {
        assert_eq!(result_cap(None).unwrap(), 1000);
        for cap in RESULT_LIMITS { assert_eq!(result_cap(Some(cap)).unwrap(), cap); }
        for cap in [0, 999, 100001, usize::MAX] { assert!(result_cap(Some(cap)).is_err()); }
    }
    #[test] fn validates_single_statement() {
        assert_eq!(single_statement(" SELECT 1; ").unwrap(), "SELECT 1");
        assert!(single_statement("SELECT 1; SELECT 2").is_err());
        assert!(single_statement(";").is_err());
    }
    #[test] fn pagination_grammar() {
        assert!(pageable("SELECT id, name FROM users ORDER BY id DESC"));
        for sql in ["SELECT * FROM users LIMIT 10", "DELETE FROM users", "SELECT sleep(1) FROM users", "SELECT * FROM users FOR UPDATE", "SELECT * FROM users -- comment"] { assert!(!pageable(sql)); }
    }
    #[test] fn quotes_database_names() {
        assert_eq!(quote_schema("a`b").unwrap(), "`a``b`");
        assert!(quote_schema("").is_err());
    }
}
