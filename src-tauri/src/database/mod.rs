mod models;
mod mysql;

use models::{DatabaseCapabilities, DatabaseEngine, EngineAvailability};

#[tauri::command]
pub fn database_capabilities() -> DatabaseCapabilities {
    DatabaseCapabilities {
        protocol_version: 1,
        engines: vec![EngineAvailability {
            engine: DatabaseEngine::Mysql,
            driver_ready: true,
        }],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mysql_driver_is_registered() {
        let capabilities = database_capabilities();
        assert_eq!(capabilities.protocol_version, 1);
        assert_eq!(capabilities.engines.len(), 1);
        assert!(capabilities.engines[0].driver_ready);
    }
}

#[tauri::command]
pub async fn database_mysql_probe(input: models::MysqlConnectionInput) -> Result<models::MysqlServerInfo, String> {
    mysql::probe(input).await
}

mod credentials;

#[tauri::command]
pub async fn database_credential_save(connection_id: String, password: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || credentials::save(&connection_id, &password))
        .await.map_err(|_| "Credential operation failed.".to_string())?
}

#[tauri::command]
pub async fn database_credential_exists(connection_id: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || credentials::load(&connection_id).map(|value| value.is_some()))
        .await.map_err(|_| "Credential operation failed.".to_string())?
}

#[tauri::command]
pub async fn database_credential_delete(connection_id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || credentials::remove(&connection_id))
        .await.map_err(|_| "Credential operation failed.".to_string())?
}

#[tauri::command]
pub async fn database_mysql_probe_saved(mut input: models::MysqlConnectionInput, connection_id: String) -> Result<models::MysqlServerInfo, String> {
    input.password = tauri::async_runtime::spawn_blocking(move || credentials::load(&connection_id))
        .await.map_err(|_| "Credential operation failed.".to_string())??
        .ok_or_else(|| "Saved password not found.".to_string())?;
    mysql::probe(input).await
}
