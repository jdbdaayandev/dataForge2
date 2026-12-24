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

mod pool;

#[tauri::command]
pub async fn database_mysql_connect(connection_id: String, mut input: models::MysqlConnectionInput, use_saved_password: bool) -> Result<models::MysqlServerInfo, String> {
    if use_saved_password {
        let id = connection_id.clone();
        input.password = tauri::async_runtime::spawn_blocking(move || credentials::load(&id))
            .await.map_err(|_| "Credential operation failed.".to_string())??
            .ok_or_else(|| "Saved password not found.".to_string())?;
    }
    pool::connect(connection_id, input).await
}

#[tauri::command]
pub async fn database_mysql_disconnect(connection_id: String) -> Result<(), String> {
    pool::disconnect(&connection_id).await
}

#[tauri::command]
pub async fn database_mysql_pool_status(connection_id: String) -> Result<models::MysqlPoolStatus, String> {
    pool::status(&connection_id).await
}

#[tauri::command]
pub async fn database_mysql_health(connection_id: String) -> Result<(), String> {
    pool::health(&connection_id).await
}

mod compatibility;

#[tauri::command]
pub async fn database_mysql_compatibility(connection_id: String) -> Result<compatibility::ServerCompatibility, String> {
    compatibility::inspect(&connection_id).await
}

mod session;

#[tauri::command]
pub async fn database_mysql_session(connection_id: String) -> Result<session::SessionSnapshot, String> {
    session::inspect(&connection_id).await
}

mod metadata;

#[tauri::command]
pub async fn database_mysql_schemas(connection_id: String) -> Result<Vec<metadata::SchemaMetadata>, String> {
    metadata::list_schemas(&connection_id).await
}

#[tauri::command]
pub async fn database_mysql_tables(connection_id: String, schema: String) -> Result<Vec<String>, String> {
    metadata::list_tables(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_views(connection_id: String, schema: String) -> Result<Vec<String>, String> {
    metadata::list_views(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_procedures(connection_id: String, schema: String) -> Result<Vec<String>, String> {
    metadata::list_procedures(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_functions(connection_id: String, schema: String) -> Result<Vec<String>, String> {
    metadata::list_functions(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_triggers(connection_id: String, schema: String) -> Result<Vec<String>, String> {
    metadata::list_triggers(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_events(connection_id: String, schema: String) -> Result<Vec<String>, String> {
    metadata::list_events(&connection_id, &schema).await
}

mod query;

#[tauri::command]
pub async fn database_mysql_execute(input: query::QueryInput) -> Result<query::QueryOutput, String> {
    query::execute(input).await
}

#[tauri::command]
pub fn database_mysql_cancel(request_id: String) -> Result<bool, String> { query::cancel(request_id) }

mod mutation;
#[tauri::command]
pub async fn database_mysql_save_rows(input: mutation::Input) -> Result<(), String> {
    mutation::save(input).await
}
