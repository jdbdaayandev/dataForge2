use super::{
    models::{MysqlConnectionInput, MysqlServerInfo},
    mysql,
};
use sqlx::{MySqlPool, mysql::MySqlPoolOptions};
use std::{
    collections::HashMap,
    sync::OnceLock,
    time::{Duration, Instant},
};
use tokio::sync::Mutex;

struct Entry {
    pool: MySqlPool,
    version: String,
}
static POOLS: OnceLock<Mutex<HashMap<String, Entry>>> = OnceLock::new();
fn registry() -> &'static Mutex<HashMap<String, Entry>> {
    POOLS.get_or_init(|| Mutex::new(HashMap::new()))
}
fn validate(id: &str) -> Result<(), String> {
    if id.is_empty()
        || id.len() > 128
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Invalid connection ID.".into());
    }
    Ok(())
}
pub async fn connect(id: String, input: MysqlConnectionInput) -> Result<MysqlServerInfo, String> {
    validate(&id)?;
    let options = mysql::connection_options(&input)?;
    let timeout = Duration::from_secs(input.timeout_seconds.clamp(1, 60));
    let started = Instant::now();
    // Serialize lifecycle changes; queries do not hold the registry lock.
    let mut entries = registry().lock().await;
    if entries.contains_key(&id) {
        return Err("Connection already open. Disconnect before reconnecting.".into());
    }
    let (pool, version) = tokio::time::timeout(timeout, async {
        let pool = MySqlPoolOptions::new()
            .max_connections(5)
            .min_connections(0)
            .acquire_timeout(timeout)
            .idle_timeout(Some(Duration::from_secs(300)))
            .max_lifetime(Some(Duration::from_secs(1800)))
            .connect_with(options)
            .await
            .map_err(|e| mysql::safe_error(e, &input.password))?;
        let version: String = sqlx::query_scalar("SELECT VERSION()")
            .fetch_one(&pool)
            .await
            .map_err(|e| mysql::safe_error(e, &input.password))?;
        Ok::<_, String>((pool, version))
    })
    .await
    .map_err(|_| "Connection timed out.".to_string())??;
    entries.insert(
        id,
        Entry {
            pool,
            version: version.clone(),
        },
    );
    Ok(MysqlServerInfo {
        version,
        latency_ms: started.elapsed().as_millis() as u64,
    })
}
pub async fn disconnect(id: &str) -> Result<(), String> {
    validate(id)?;
    let mut entries = registry().lock().await;
    if let Some(entry) = entries.remove(id) {
        entry.pool.close().await;
    }
    Ok(())
}
pub async fn get(id: &str) -> Result<MySqlPool, String> {
    validate(id)?;
    registry()
        .lock()
        .await
        .get(id)
        .map(|e| e.pool.clone())
        .ok_or_else(|| "Connection is not open.".into())
}
pub async fn status(id: &str) -> Result<super::models::MysqlPoolStatus, String> {
    validate(id)?;
    let entries = registry().lock().await;
    Ok(match entries.get(id) {
        Some(e) => super::models::MysqlPoolStatus {
            connected: !e.pool.is_closed(),
            version: Some(e.version.clone()),
            size: e.pool.size(),
            idle: e.pool.num_idle(),
        },
        None => super::models::MysqlPoolStatus {
            connected: false,
            version: None,
            size: 0,
            idle: 0,
        },
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn validates_ids() {
        assert!(validate("abc-123").is_ok());
        assert!(validate("../bad").is_err());
        assert!(validate("").is_err());
    }
}

/// Check actual server availability, not merely whether a pool exists.
pub async fn health(id: &str) -> Result<(), String> {
    let pool = get(id).await?;
    tokio::time::timeout(Duration::from_secs(5), async {
        sqlx::query("SELECT 1")
            .execute(&pool)
            .await
            .map(|_| ())
            .map_err(|_| {
                "Database server is unavailable. Check the server and network, then reconnect."
                    .to_string()
            })
    })
    .await
    .map_err(|_| "Database health check timed out. Try reconnecting.".to_string())?
}
