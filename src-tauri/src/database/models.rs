use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DatabaseEngine {
    Mysql,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineAvailability {
    pub engine: DatabaseEngine,
    pub driver_ready: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseCapabilities {
    pub protocol_version: u32,
    pub engines: Vec<EngineAvailability>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MysqlConnectionInput {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub tls_mode: String,
    pub timeout_seconds: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MysqlServerInfo {
    pub version: String,
    pub latency_ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MysqlPoolStatus {
    pub connected: bool,
    pub version: Option<String>,
    pub size: u32,
    pub idle: usize,
}
