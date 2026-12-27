use futures_util::TryStreamExt;
use serde::{Deserialize, Serialize};
use sqlx::{Column, Executor, Row, TypeInfo, ValueRef};
use std::{
    fs::OpenOptions,
    io::{BufWriter, Write},
    path::{Path, PathBuf},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextInput {
    connection_id: String,
    database: String,
    table: String,
    columns: Vec<String>,
    destination: String,
    job_id: String,
    format: Format,
}
#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Format {
    Json,
    Sql,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TextProgress {
    job_id: String,
    rows_processed: String,
    bytes_processed: String,
}
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn quote(s: &str) -> Result<String, String> {
    if s.is_empty() || s.chars().count() > 64 || s.chars().any(char::is_control) {
        return Err("Invalid identifier".into());
    }
    Ok(format!("`{}`", s.replace('`', "``")))
}
fn hex(data: &[u8]) -> String {
    data.iter().map(|b| format!("{b:02X}")).collect()
}
fn sql_value(data: &[u8], binary: bool) -> Result<String, String> {
    if binary {
        return Ok(format!("X'{}'", hex(data)));
    }
    std::str::from_utf8(data)
        .map_err(|_| "Non-UTF-8 text cannot be safely exported as SQL".to_string())?;
    Ok(format!("CONVERT(X'{}' USING utf8mb4)", hex(data)))
}
struct Partial(PathBuf);
impl Drop for Partial {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}
fn write(w: &mut impl Write, bytes: &mut u64, s: &str) -> Result<(), String> {
    w.write_all(s.as_bytes()).map_err(err)?;
    *bytes += s.len() as u64;
    Ok(())
}
pub async fn export(app: AppHandle, input: TextInput) -> Result<TextProgress, String> {
    crate::licensing::require(crate::licensing::Feature::AdvancedTransfer).await?;

    if input.columns.is_empty() || input.columns.len() > 4096 {
        return Err("Select 1–4096 columns".into());
    }
    let mut seen = std::collections::HashSet::new();
    if input.columns.iter().any(|c| !seen.insert(c.to_lowercase())) {
        return Err("Duplicate columns".into());
    }
    let columns = input
        .columns
        .iter()
        .map(|c| quote(c))
        .collect::<Result<Vec<_>, _>>()?;
    let table = format!("{}.{}", quote(&input.database)?, quote(&input.table)?);
    let sql = format!("SELECT {} FROM {}", columns.join(", "), table);
    let json = input.format == Format::Json;
    let folder = Path::new(&input.destination);
    if !folder.is_absolute() || !folder.is_dir() {
        return Err("Choose an existing absolute destination folder".into());
    }
    let target = folder.join(format!(
        "table_{}.{}",
        hex(input.table.as_bytes()).to_lowercase(),
        if json { "json" } else { "sql" }
    ));
    if target.exists() {
        return Err("Destination file already exists".into());
    }
    if input.job_id.is_empty()
        || input.job_id.len() > 128
        || !input
            .job_id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-')
    {
        return Err("Invalid job ID".into());
    }
    let temp = folder.join(format!(".dataforge-{}.part", input.job_id));
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(err)?;
    let partial = Partial(temp);
    let mut writer = BufWriter::with_capacity(65536, file);
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(err)?;
    conn.close_on_drop();
    let mut rows = 0u64;
    let mut bytes = 0u64;
    let mut last = Instant::now();
    let prefix = format!("INSERT INTO {} ({}) VALUES\n", table, columns.join(", "));
    write(
        &mut writer,
        &mut bytes,
        if json {
            "[\n"
        } else {
            "-- DataForge data-only export. Existing compatible table required.\n"
        },
    )?;
    let mut batch = 0usize;
    let mut batch_bytes = 0usize;
    let mut stream = (&mut *conn).fetch(sql.as_str());
    while let Some(row) = tokio::time::timeout(Duration::from_secs(120), stream.try_next())
        .await
        .map_err(|_| "Export stalled for 120 seconds".to_string())?
        .map_err(err)?
    {
        let mut values = Vec::with_capacity(row.len());
        for i in 0..row.len() {
            if row.try_get_raw(i).map_err(err)?.is_null() {
                values.push(if json { "null".into() } else { "NULL".into() });
                continue;
            }
            let data: Vec<u8> = row.try_get_unchecked(i).map_err(err)?;
            let kind = row.columns()[i].type_info().name();
            let binary = kind.contains("BINARY")
                || kind.contains("BLOB")
                || kind == "BIT"
                || kind == "GEOMETRY";
            if !json && kind == "GEOMETRY" {
                return Err("Spatial columns are not supported in SQL data export".into());
            }
            let value = if json {
                if binary || std::str::from_utf8(&data).is_err() {
                    serde_json::json!({"$hex":hex(&data)}).to_string()
                } else {
                    serde_json::to_string(std::str::from_utf8(&data).map_err(err)?).map_err(err)?
                }
            } else {
                sql_value(&data, binary)?
            };
            values.push(value);
        }
        if json {
            let fields = input
                .columns
                .iter()
                .zip(values.iter())
                .map(|(k, v)| Ok(format!("{}:{}", serde_json::to_string(k).map_err(err)?, v)))
                .collect::<Result<Vec<String>, String>>()?;
            let line = format!(
                "{}  {{{}}}",
                if rows == 0 { "" } else { ",\n" },
                fields.join(",")
            );
            write(&mut writer, &mut bytes, &line)?;
        } else {
            let line = format!("({})", values.join(", "));
            if batch > 0
                && (batch >= 500 || batch_bytes.saturating_add(line.len() + 2) > 512 * 1024)
            {
                write(&mut writer, &mut bytes, ";\n")?;
                batch = 0;
                batch_bytes = 0;
            }
            if batch == 0 {
                write(&mut writer, &mut bytes, &prefix)?;
                batch_bytes = prefix.len();
            } else {
                write(&mut writer, &mut bytes, ",\n")?;
            }
            write(&mut writer, &mut bytes, &line)?;
            batch += 1;
            batch_bytes += line.len() + 2;
        }
        rows += 1;
        if last.elapsed() >= Duration::from_millis(250) {
            let _ = app.emit(
                "dataforge-text-progress",
                TextProgress {
                    job_id: input.job_id.clone(),
                    rows_processed: rows.to_string(),
                    bytes_processed: bytes.to_string(),
                },
            );
            last = Instant::now();
        }
    }
    drop(stream);
    if json {
        write(&mut writer, &mut bytes, "\n]\n")?;
    } else if batch > 0 {
        write(&mut writer, &mut bytes, ";\n")?;
    }
    writer.flush().map_err(err)?;
    writer.get_ref().sync_all().map_err(err)?;
    drop(writer);
    std::fs::hard_link(&partial.0, &target).map_err(err)?;
    Ok(TextProgress {
        job_id: input.job_id,
        rows_processed: rows.to_string(),
        bytes_processed: bytes.to_string(),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn literals() {
        assert_eq!(
            sql_value(b"a'\\", false).unwrap(),
            "CONVERT(X'61275C' USING utf8mb4)"
        );
        assert_eq!(sql_value(&[0, 255], true).unwrap(), "X'00FF'");
        assert!(sql_value(&[255], false).is_err());
        assert_eq!(quote("a`b").unwrap(), "`a``b`");
    }
}
