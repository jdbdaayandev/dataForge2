mod account_administration;
mod database;
mod draft_recovery;
mod innodb_diagnostics;
mod model_reverse;
mod process_administration;
mod server_status;
mod server_variables;
mod storage_analysis;
mod table_maintenance;

use tauri::{AppHandle, Manager};

#[tauri::command]
async fn finish_startup(app: AppHandle) -> Result<(), String> {
    let main = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window was not found".to_string())?;
    main.show().map_err(|error| error.to_string())?;
    if let Some(splash) = app.get_webview_window("splashscreen") {
        splash.close().map_err(|error| error.to_string())?;
    }
    let _ = main.set_focus();
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // Do not expose the main window before startup/recovery finishes.
            if let Some(splash) = app.get_webview_window("splashscreen") {
                if splash.is_visible().unwrap_or(false) {
                    let _ = splash.set_focus();
                    return;
                }
            }
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.unminimize();
                let _ = main.show();
                let _ = main.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            model_reverse::database_model_reverse,
            storage_analysis::database_storage_analysis,
            table_maintenance::database_maintenance_run,
            table_maintenance::database_maintenance_tables,
            innodb_diagnostics::database_innodb_diagnostics,
            server_status::database_server_status,
            server_variables::database_server_variables,
            process_administration::database_process_kill,
            process_administration::database_process_snapshot,
            account_administration::database_change_column_privilege,
            account_administration::database_change_table_privilege,
            account_administration::database_change_schema_privilege,
            account_administration::database_change_global_privilege,
            account_administration::database_account_privileges,
            account_administration::database_modify_account,
            account_administration::database_change_account_password,
            account_administration::database_create_account,
            finish_startup,
            draft_recovery::draft_encrypt,
            draft_recovery::draft_decrypt,
            database::database_capabilities,
            database::database_mysql_probe,
            database::database_credential_save,
            database::database_credential_exists,
            database::database_credential_delete,
            database::database_mysql_probe_saved,
            database::database_mysql_connect,
            database::database_mysql_disconnect,
            database::database_mysql_pool_status,
            database::database_mysql_health,
            database::database_mysql_compatibility,
            database::database_mysql_session,
            database::database_mysql_schemas,
            database::database_mysql_tables,
            database::database_mysql_views,
            database::database_mysql_procedures,
            database::database_mysql_functions,
            database::database_mysql_triggers,
            database::database_mysql_events,
            database::database_mysql_execute,
            database::database_mysql_execute_stream,
            database::database_mysql_cancel,
            database::database_mysql_save_rows,
            database::database_transfer_validate,
            database::database_xlsx_export,
            database::database_text_export,
            database::database_export_open_folder,
            database::database_batch_import,
            database::database_stream_pick,
            database::database_stream_preview,
            database::database_stream_import,
            database::database_stream_cancel,
            database::database_backup_inventory,
            database::database_structure_backup,
            database::restore::restore_pick,
            database::restore::restore_inspect,
            database::workspace::workspace_root,
            database::workspace::workspace_folder,
            database::workspace::workspace_choose,
            database::workspace::workspace_set,
            database::workspace::workspace_save_result,
            database::workspace::workspace_stream_result,
            database::workspace::workspace_direct_query_export,
            database::database_backup_pick_destination,
            database::restore::restore_execute,
            database::restore::sql_file_execute,
            database::restore::sql_file_detect_encoding,
            database::backup_jobs::backup_job_cancel,
            database::comparison::comparison_inventory,
            database::comparison::comparison_structure,
            database::comparison::comparison_details,
            database::comparison::comparison_sync_create,
            database::comparison::comparison_data,
            database::comparison::comparison_record,
            database::comparison::comparison_sync_data,
            database::comparison::comparison_save_report,
            database::object_management::database_object_definition,
            database::object_management::database_procedure_change,
            database::object_management::database_procedure_parameters,
            database::object_management::database_procedure_call,
            database::object_management::database_managed_object_change,
            database::object_management::database_object_dependencies,
            guardian::guardian_analyze,
            guardian::impact::guardian_estimate,
            licensing::licensing_status,
            licensing::device::licensing_device_identity,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running DataForge 2");
}

mod guardian;

mod licensing;
