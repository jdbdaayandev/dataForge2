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
pub async fn database_mysql_probe(
    input: models::MysqlConnectionInput,
) -> Result<models::MysqlServerInfo, String> {
    mysql::probe(input).await
}

mod credentials;

#[tauri::command]
pub async fn database_credential_save(
    connection_id: String,
    password: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || credentials::save(&connection_id, &password))
        .await
        .map_err(|_| "Credential operation failed.".to_string())?
}

#[tauri::command]
pub async fn database_credential_exists(connection_id: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        credentials::load(&connection_id).map(|value| value.is_some())
    })
    .await
    .map_err(|_| "Credential operation failed.".to_string())?
}

#[tauri::command]
pub async fn database_credential_delete(connection_id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || credentials::remove(&connection_id))
        .await
        .map_err(|_| "Credential operation failed.".to_string())?
}

#[tauri::command]
pub async fn database_mysql_probe_saved(
    mut input: models::MysqlConnectionInput,
    connection_id: String,
) -> Result<models::MysqlServerInfo, String> {
    input.password =
        tauri::async_runtime::spawn_blocking(move || credentials::load(&connection_id))
            .await
            .map_err(|_| "Credential operation failed.".to_string())??
            .ok_or_else(|| "Saved password not found.".to_string())?;
    mysql::probe(input).await
}

pub(crate) mod pool;

#[tauri::command]
pub async fn database_mysql_connect(
    connection_id: String,
    mut input: models::MysqlConnectionInput,
    use_saved_password: bool,
) -> Result<models::MysqlServerInfo, String> {
    if use_saved_password {
        let id = connection_id.clone();
        input.password = tauri::async_runtime::spawn_blocking(move || credentials::load(&id))
            .await
            .map_err(|_| "Credential operation failed.".to_string())??
            .ok_or_else(|| "Saved password not found.".to_string())?;
    }
    pool::connect(connection_id, input).await
}

#[tauri::command]
pub async fn database_mysql_disconnect(connection_id: String) -> Result<(), String> {
    pool::disconnect(&connection_id).await
}

#[tauri::command]
pub async fn database_mysql_pool_status(
    connection_id: String,
) -> Result<models::MysqlPoolStatus, String> {
    pool::status(&connection_id).await
}

#[tauri::command]
pub async fn database_mysql_health(connection_id: String) -> Result<(), String> {
    pool::health(&connection_id).await
}

mod compatibility;

#[tauri::command]
pub async fn database_mysql_compatibility(
    connection_id: String,
) -> Result<compatibility::ServerCompatibility, String> {
    compatibility::inspect(&connection_id).await
}

mod session;

#[tauri::command]
pub async fn database_mysql_session(
    connection_id: String,
) -> Result<session::SessionSnapshot, String> {
    session::inspect(&connection_id).await
}

mod metadata;

#[tauri::command]
pub async fn database_mysql_schemas(
    connection_id: String,
) -> Result<Vec<metadata::SchemaMetadata>, String> {
    metadata::list_schemas(&connection_id).await
}

#[tauri::command]
pub async fn database_mysql_tables(
    connection_id: String,
    schema: String,
) -> Result<Vec<String>, String> {
    metadata::list_tables(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_views(
    connection_id: String,
    schema: String,
) -> Result<Vec<String>, String> {
    metadata::list_views(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_procedures(
    connection_id: String,
    schema: String,
) -> Result<Vec<String>, String> {
    metadata::list_procedures(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_functions(
    connection_id: String,
    schema: String,
) -> Result<Vec<String>, String> {
    metadata::list_functions(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_triggers(
    connection_id: String,
    schema: String,
) -> Result<Vec<String>, String> {
    metadata::list_triggers(&connection_id, &schema).await
}

#[tauri::command]
pub async fn database_mysql_events(
    connection_id: String,
    schema: String,
) -> Result<Vec<String>, String> {
    metadata::list_events(&connection_id, &schema).await
}

mod query;

#[tauri::command]
pub async fn database_mysql_execute(
    input: query::QueryInput,
) -> Result<query::QueryOutput, String> {
    query::execute(input).await
}

#[tauri::command]
pub async fn database_mysql_execute_stream(
    input: query::QueryInput,
    on_batch: tauri::ipc::Channel<query::QueryBatch>,
) -> Result<query::QueryOutput, String> {
    query::execute_with_channel(input, Some(on_batch)).await
}

#[tauri::command]
pub fn database_mysql_cancel(request_id: String) -> Result<bool, String> {
    query::cancel(request_id)
}

mod mutation;
#[tauri::command]
pub async fn database_mysql_save_rows(input: mutation::Input) -> Result<(), String> {
    mutation::save(input).await
}

mod transfer;

#[tauri::command]
pub fn database_transfer_validate(
    input: transfer::TransferPlan,
) -> Result<transfer::TransferPreview, String> {
    transfer::database_transfer_validate(input)
}

mod xlsx_export;

#[tauri::command]
pub async fn database_xlsx_export(
    app: tauri::AppHandle,
    input: xlsx_export::XlsxInput,
) -> Result<xlsx_export::XlsxProgress, String> {
    xlsx_export::export(app, input).await
}

mod text_export;

#[tauri::command]
pub async fn database_text_export(
    app: tauri::AppHandle,
    input: text_export::TextInput,
) -> Result<text_export::TextProgress, String> {
    text_export::export(app, input).await
}

#[tauri::command]
pub fn database_export_open_folder(destination: String) -> Result<(), String> {
    let folder = std::path::Path::new(&destination);
    if !folder.is_absolute() || !folder.is_dir() {
        return Err("Destination folder is unavailable".into());
    }
    let folder = std::fs::canonicalize(folder).map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    let mut command = std::process::Command::new("explorer.exe");
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let mut command = std::process::Command::new("xdg-open");
    command.arg(folder).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

mod batch_import;

#[tauri::command]
pub async fn database_batch_import(
    app: tauri::AppHandle,
    input: batch_import::ImportInput,
) -> Result<batch_import::ImportProgress, String> {
    batch_import::run(app, input).await
}

mod stream_import;

#[tauri::command]
pub async fn database_stream_pick() -> Result<Option<String>, String> {
    stream_import::pick().await
}

#[tauri::command]
pub async fn database_stream_preview(
    source: stream_import::Source,
) -> Result<stream_import::Preview, String> {
    stream_import::preview(source).await
}

#[tauri::command]
pub async fn database_stream_import(
    app: tauri::AppHandle,
    input: stream_import::Input,
) -> Result<stream_import::Progress, String> {
    stream_import::run(app, input).await
}

#[tauri::command]
pub fn database_stream_cancel(job_id: String) -> Result<bool, String> {
    stream_import::cancel(job_id)
}

mod backup;

#[tauri::command]
pub async fn database_backup_inventory(
    input: backup::BackupInput,
) -> Result<backup::BackupInventory, String> {
    backup::inventory(input).await
}

mod structure_backup;

#[tauri::command]
pub async fn database_structure_backup(
    app: tauri::AppHandle,
    input: structure_backup::StructureInput,
) -> Result<structure_backup::StructureResult, String> {
    structure_backup::run(app, input).await
}

pub mod restore;

pub mod workspace;

#[tauri::command]
pub async fn database_backup_pick_destination(compressed: bool) -> Result<Option<String>, String> {
    structure_backup::pick_destination(compressed).await
}

pub mod backup_jobs;

pub mod comparison;

pub mod object_management;
