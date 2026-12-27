use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager};
const DIRS: &[&str] = &[
    "Backups",
    "Exports/CSV",
    "Exports/Excel",
    "Exports/JSON",
    "Exports/SQL",
    "Imports",
    "Queries",
    "Reports/StructureComparison",
    "Reports/DataComparison",
    "Scripts",
    "Logs",
    "Recovery",
    "Temp",
];
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn config(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_config_dir()
        .map_err(err)?
        .join("workspace-path.txt"))
}
fn prepare(root: &Path) -> Result<(), String> {
    if !root.is_absolute() {
        return Err("Choose an absolute workspace path".into());
    }
    for d in DIRS {
        fs::create_dir_all(root.join(d)).map_err(err)?;
    }
    let probe = root
        .join("Temp")
        .join(format!(".probe-{}", std::process::id()));
    let f = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&probe)
        .map_err(err)?;
    drop(f);
    fs::remove_file(probe).map_err(err)
}
pub fn root(app: &AppHandle) -> Result<PathBuf, String> {
    let p = config(app)?;
    let root = match fs::read_to_string(p) {
        Ok(s) => PathBuf::from(s),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            app.path().document_dir().map_err(err)?.join("Hexora")
        }
        Err(e) => return Err(err(e)),
    };
    prepare(&root)?;
    Ok(root)
}
fn folder(root: &Path, kind: &str) -> Result<PathBuf, String> {
    if !DIRS.contains(&kind) {
        return Err("Unknown workspace category".into());
    }
    Ok(root.join(kind))
}
fn string(p: PathBuf) -> Result<String, String> {
    p.into_os_string()
        .into_string()
        .map_err(|_| "Path is not Unicode".into())
}
#[tauri::command]
pub async fn workspace_root(app: AppHandle) -> Result<String, String> {
    string(root(&app)?)
}
#[tauri::command]
pub async fn workspace_folder(app: AppHandle, kind: String) -> Result<String, String> {
    string(folder(&root(&app)?, &kind)?)
}
#[tauri::command]
pub async fn workspace_choose(app: AppHandle) -> Result<Option<String>, String> {
    let mut d = rfd::AsyncFileDialog::new();
    if let Ok(p) = root(&app) {
        d = d.set_directory(p);
    }
    d.pick_folder()
        .await
        .map(|p| string(p.path().to_owned()))
        .transpose()
}
#[tauri::command]
pub async fn workspace_set(app: AppHandle, path: Option<String>) -> Result<String, String> {
    let p = match path {
        Some(s) => PathBuf::from(s),
        None => app.path().document_dir().map_err(err)?.join("Hexora"),
    };
    prepare(&p)?;
    let c = config(&app)?;
    fs::create_dir_all(c.parent().ok_or("Invalid config path")?).map_err(err)?;
    let s = string(p)?;
    fs::write(c, &s).map_err(err)?;
    Ok(s)
}
#[tauri::command]
pub async fn workspace_save_result(
    app: AppHandle,
    format: String,
    name: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let kind = match format.as_str() {
        "csv" => "Exports/CSV",
        "xlsx" => "Exports/Excel",
        "json" => "Exports/JSON",
        _ => return Err("Invalid export format".into()),
    };
    if bytes.len() > 32 * 1024 * 1024 {
        return Err("Use Export Data for results above 32 MiB".into());
    }
    let safe: String = name
        .chars()
        .take(100)
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(err)?
        .as_millis();
    let p = folder(&root(&app)?, kind)?.join(format!("result-{}-{}.{}", safe, stamp, format));
    let mut f = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&p)
        .map_err(err)?;
    if let Err(e) = f.write_all(&bytes).and_then(|_| f.sync_all()) {
        drop(f);
        let _ = fs::remove_file(&p);
        return Err(err(e));
    }
    string(p)
}

// Only backend-created paths are accepted. Partial files are removed on abort.
use super::xlsx_export::{MAX_ROWS, finish_sheet, manifest, sheet, write_row};
struct ExcelExport {
    zip: zip::ZipWriter<fs::File>,
    headers: Vec<Option<String>>,
    columns: usize,
    sheets: u32,
    row: u32,
}
struct ResultExport {
    file: Option<fs::File>,
    excel: Option<ExcelExport>,
    partial: PathBuf,
    destination: PathBuf,
}
impl Drop for ResultExport {
    fn drop(&mut self) {
        self.file.take();
        self.excel.take();
        let _ = fs::remove_file(&self.partial);
    }
}
static RESULT_EXPORTS: std::sync::OnceLock<
    std::sync::Mutex<std::collections::HashMap<String, ResultExport>>,
> = std::sync::OnceLock::new();
#[tauri::command]
pub async fn workspace_stream_result(
    app: AppHandle,
    action: String,
    id: String,
    format: Option<String>,
    name: Option<String>,
    chunk: Option<String>,
) -> Result<String, String> {
    let mut jobs = RESULT_EXPORTS
        .get_or_init(Default::default)
        .lock()
        .map_err(err)?;
    match action.as_str() {
        "begin" => {
            if jobs.len() >= 4 {
                return Err("Too many active exports".into());
            }
            let format = format.as_deref().unwrap_or("");
            let kind = match format {
                "csv" => "Exports/CSV",
                "json" => "Exports/JSON",
                "xlsx" => "Exports/Excel",
                _ => return Err("Unsupported streaming format".into()),
            };
            static SEQUENCE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
            let stamp = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(err)?
                .as_nanos();
            let token = format!(
                "{}-{}-{}",
                std::process::id(),
                stamp,
                SEQUENCE.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
            );
            let safe: String = name
                .unwrap_or_default()
                .chars()
                .take(100)
                .map(|c| {
                    if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                        c
                    } else {
                        '_'
                    }
                })
                .collect();
            let destination =
                folder(&root(&app)?, kind)?.join(format!("result-{}-{}.{}", safe, token, format));
            let partial = destination.with_extension("partial");
            let file = fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&partial)
                .map_err(err)?;
            let mut job = ResultExport {
                file: Some(file),
                excel: None,
                partial,
                destination,
            };
            if format == "xlsx" {
                let (columns, headers): (usize, Vec<Option<String>>) =
                    serde_json::from_str(&chunk.ok_or("Missing Excel configuration")?)
                        .map_err(err)?;
                if columns == 0
                    || columns > 16384
                    || (!headers.is_empty() && headers.len() != columns)
                {
                    return Err("Invalid Excel columns".into());
                }
                let mut zip = zip::ZipWriter::new(job.file.take().ok_or("Export closed")?);
                let row = sheet(&mut zip, 1, &headers)?;
                job.excel = Some(ExcelExport {
                    zip,
                    headers,
                    columns,
                    sheets: 1,
                    row,
                });
            }
            jobs.insert(token.clone(), job);
            Ok(token)
        }
        "append" => {
            let data = chunk.ok_or("Missing export chunk")?;
            if data.len() > 8 * 1024 * 1024 {
                return Err("Export chunk exceeds 8 MiB".into());
            }
            let job = jobs.get_mut(&id).ok_or("Unknown export")?;
            if let Some(excel) = job.excel.as_mut() {
                let rows: Vec<Vec<Option<String>>> = serde_json::from_str(&data).map_err(err)?;
                for values in rows {
                    if values.len() != excel.columns {
                        return Err("Invalid Excel row width".into());
                    }
                    if excel.row == MAX_ROWS {
                        finish_sheet(&mut excel.zip)?;
                        excel.sheets += 1;
                        excel.row = sheet(&mut excel.zip, excel.sheets, &excel.headers)?;
                    }
                    excel.row += 1;
                    write_row(&mut excel.zip, excel.row, &values)?;
                }
            } else {
                job.file
                    .as_mut()
                    .ok_or("Export closed")?
                    .write_all(data.as_bytes())
                    .map_err(err)?;
            }
            Ok(String::new())
        }
        "finish" => {
            let mut job = jobs.remove(&id).ok_or("Unknown export")?;
            let file = if let Some(mut excel) = job.excel.take() {
                finish_sheet(&mut excel.zip)?;
                manifest(&mut excel.zip, excel.sheets)?;
                excel.zip.finish().map_err(err)?
            } else {
                job.file.take().ok_or("Export closed")?
            };
            file.sync_all().map_err(err)?;
            drop(file);
            fs::rename(&job.partial, &job.destination).map_err(err)?;
            string(job.destination.clone())
        }
        "abort" => {
            jobs.remove(&id);
            Ok(String::new())
        }
        _ => Err("Unknown export action".into()),
    }
}

#[tauri::command]
pub async fn workspace_direct_query_export(
    app: AppHandle,
    input: super::query::QueryInput,
    options: super::query::DirectOptions,
    progress: tauri::ipc::Channel<u64>,
) -> Result<String, String> {
    super::query::direct_export(app, input, options, progress).await
}
