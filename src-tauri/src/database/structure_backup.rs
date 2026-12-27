use flate2::{Compression, write::GzEncoder};
use futures_util::TryStreamExt;
use serde::{Deserialize, Serialize};
use sqlx::{Column, Executor, Row, TypeInfo, ValueRef};
use std::fs::File;
use std::time::{Duration, Instant};
use std::{
    collections::HashSet,
    fs::OpenOptions,
    io::{BufWriter, Write},
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Emitter};

enum BackupWriter {
    Plain(BufWriter<File>),
    Gzip(GzEncoder<BufWriter<File>>),
}
impl Write for BackupWriter {
    fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
        match self {
            Self::Plain(w) => w.write(b),
            Self::Gzip(w) => w.write(b),
        }
    }
    fn flush(&mut self) -> std::io::Result<()> {
        match self {
            Self::Plain(w) => w.flush(),
            Self::Gzip(w) => w.flush(),
        }
    }
}
impl BackupWriter {
    fn finish(self) -> std::io::Result<u64> {
        let mut w = match self {
            Self::Plain(w) => w,
            Self::Gzip(w) => w.finish()?,
        };
        w.flush()?;
        w.get_ref().sync_all()?;
        Ok(w.get_ref().metadata()?.len())
    }
}

pub async fn pick_destination(compressed: bool) -> Result<Option<String>, String> {
    let path = tauri::async_runtime::spawn_blocking(move || {
        let (label, ext, name) = if compressed {
            ("Gzip SQL backup", "gz", "backup.sql.gz")
        } else {
            ("SQL backup", "sql", "backup.sql")
        };
        rfd::FileDialog::new()
            .add_filter(label, &[ext])
            .set_file_name(name)
            .save_file()
    })
    .await
    .map_err(err)?;
    path.map(|p| {
        p.into_os_string()
            .into_string()
            .map_err(|_| "Destination is not valid Unicode".to_string())
    })
    .transpose()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StructureInput {
    connection_id: String,
    database: String,
    tables: Vec<String>,
    destination: String,
    job_id: String,
    #[serde(default = "default_structure")]
    include_structure: bool,
    #[serde(default)]
    include_data: bool,
    #[serde(default)]
    include_objects: bool,
    #[serde(default)]
    compressed: bool,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StructureProgress {
    job_id: String,
    completed: usize,
    total: usize,
    current: String,
    rows: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StructureResult {
    tables: usize,
    bytes: String,
    destination: String,
    rows: String,
}
fn default_structure() -> bool {
    true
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
struct Partial(PathBuf);
impl Drop for Partial {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}
pub async fn run(app: AppHandle, input: StructureInput) -> Result<StructureResult, String> {
    let job = super::backup_jobs::Job::start(&input.job_id)?;
    if input.include_objects && !input.include_structure {
        return Err("Object backup requires table structure".into());
    }
    if !input.include_structure && !input.include_data {
        return Err("Select backup content".into());
    }
    let db = quote(&input.database)?;
    if input.tables.is_empty()
        || input.tables.len() > 10000
        || input.tables.iter().collect::<HashSet<_>>().len() != input.tables.len()
    {
        return Err("Select 1–10000 distinct tables.".into());
    }
    if input.job_id.len() != 36
        || !input
            .job_id
            .bytes()
            .all(|b| b.is_ascii_hexdigit() || b == b'-')
    {
        return Err("Invalid job ID".into());
    }
    let target = Path::new(&input.destination);
    let suffix = if input.compressed { ".sql.gz" } else { ".sql" };
    if !target.is_absolute() || !input.destination.to_ascii_lowercase().ends_with(suffix) {
        return Err(format!("Choose an absolute {suffix} file path"));
    }
    if target.exists() {
        return Err("Destination already exists; choose another filename.".into());
    }
    let parent = target.parent().ok_or("Missing destination directory")?;
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(err)?;
    conn.close_on_drop();
    let tmp = parent.join(format!(".hexora-{}.part", input.job_id));
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp)
        .map_err(err)?;
    let _cleanup = Partial(tmp.clone());
    let buffer = BufWriter::with_capacity(65536, file);
    let mut writer = if input.compressed {
        BackupWriter::Gzip(GzEncoder::new(buffer, Compression::fast()))
    } else {
        BackupWriter::Plain(buffer)
    };
    let mut rows = 0u64;
    let mut last = Instant::now();
    let mut mode: String = sqlx::query_scalar("SELECT @@SESSION.sql_mode")
        .fetch_one(&mut *conn)
        .await
        .map_err(err)?;
    if !mode
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b',')
    {
        return Err("Unexpected SQL mode".into());
    }
    if !mode.split(',').any(|m| m == "NO_AUTO_VALUE_ON_ZERO") {
        if !mode.is_empty() {
            mode.push(',');
        }
        mode.push_str("NO_AUTO_VALUE_ON_ZERO");
    }
    (&mut *conn)
        .execute("SET NAMES utf8mb4")
        .await
        .map_err(err)?;
    (&mut *conn)
        .execute("SET SESSION time_zone = '+00:00'")
        .await
        .map_err(err)?;
    (&mut *conn)
        .execute("SET SESSION sql_quote_show_create = 1")
        .await
        .map_err(err)?;
    writeln!(writer,"-- Hexora SQL backup\n-- Select the intended destination database before running.\nSET NAMES utf8mb4;\nSET @HEXORA_OLD_TZ=@@SESSION.TIME_ZONE;\nSET TIME_ZONE='+00:00';\nSET @HEXORA_OLD_MODE=@@SESSION.SQL_MODE;\nSET SESSION SQL_MODE='{mode}';\nSET @HEXORA_OLD_FK=@@SESSION.FOREIGN_KEY_CHECKS;\nSET FOREIGN_KEY_CHECKS=0;\n").map_err(err)?;
    if input.include_data {
        (&mut *conn)
            .execute("SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ")
            .await
            .map_err(err)?;
        (&mut *conn)
            .execute("START TRANSACTION WITH CONSISTENT SNAPSHOT")
            .await
            .map_err(err)?;
    }
    for (i, table) in input.tables.iter().enumerate() {
        job.check()?;
        let name = quote(table)?;
        let kind:Option<String>=sqlx::query_scalar("SELECT TABLE_TYPE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?").bind(&input.database).bind(table).fetch_optional(&mut *conn).await.map_err(err)?;
        if kind.as_deref() != Some("BASE TABLE") {
            return Err(format!("Not a visible base table: {table}"));
        }
        if input.include_structure {
            let sql = format!("SHOW CREATE TABLE {db}.{name}");
            let row = (&mut *conn).fetch_one(sql.as_str()).await.map_err(err)?;
            let ddl: String = row.try_get_unchecked(1).map_err(err)?;
            if !ddl.starts_with("CREATE TABLE ") {
                return Err(format!("Unexpected definition for {table}"));
            }
            writeln!(writer, "{};\n", ddl.trim_end_matches(';')).map_err(err)?;
        }
        if input.include_data {
            let engine:Option<String>=sqlx::query_scalar("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?").bind(&input.database).bind(table).fetch_one(&mut *conn).await.map_err(err)?;
            if !engine
                .as_deref()
                .is_some_and(|e| e.eq_ignore_ascii_case("InnoDB"))
            {
                return Err(format!("Consistent data backup requires InnoDB: {table}"));
            }
            let metadata=sqlx::query("SELECT COLUMN_NAME, EXTRA, DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? ORDER BY ORDINAL_POSITION").bind(&input.database).bind(table).fetch_all(&mut *conn).await.map_err(err)?;
            let mut cols = Vec::new();
            let mut bits = Vec::new();
            for m in metadata {
                let col: String = m.try_get(0).map_err(err)?;
                let extra: String = m.try_get(1).map_err(err)?;
                let kind: String = m.try_get(2).map_err(err)?;
                if extra.to_uppercase().contains("VIRTUAL GENERATED")
                    || extra.to_uppercase().contains("STORED GENERATED")
                    || extra.to_uppercase().contains("PERSISTENT GENERATED")
                    || extra.eq_ignore_ascii_case("VIRTUAL")
                    || extra.eq_ignore_ascii_case("PERSISTENT")
                    || extra.eq_ignore_ascii_case("STORED")
                {
                    continue;
                }
                if [
                    "geometry",
                    "point",
                    "linestring",
                    "polygon",
                    "multipoint",
                    "multilinestring",
                    "multipolygon",
                    "geometrycollection",
                ]
                .contains(&kind.as_str())
                {
                    return Err(format!("Spatial column unsupported: {table}.{col}"));
                }
                cols.push(quote(&col)?);
                bits.push(kind == "bit");
            }
            if cols.is_empty() {
                return Err(format!("No writable columns: {table}"));
            }
            let projection = cols
                .iter()
                .zip(&bits)
                .map(|(c, b)| {
                    if *b {
                        format!("CAST({c} AS UNSIGNED)")
                    } else {
                        c.clone()
                    }
                })
                .collect::<Vec<_>>()
                .join(", ");
            let sql = format!("SELECT {projection} FROM {db}.{name}");
            let prefix = format!("INSERT INTO {name} ({}) VALUES\n", cols.join(", "));
            let mut stream = (&mut *conn).fetch(sql.as_str());
            let mut batch = 0usize;
            let mut size = 0usize;
            while let Some(row) = tokio::time::timeout(Duration::from_secs(120), stream.try_next())
                .await
                .map_err(|_| format!("Backup stalled: {table}"))?
                .map_err(err)?
            {
                job.check()?;
                let mut values = Vec::with_capacity(row.len());
                for j in 0..row.len() {
                    if row.try_get_raw(j).map_err(err)?.is_null() {
                        values.push("NULL".into());
                        continue;
                    }
                    let raw: Vec<u8> = row.try_get_unchecked(j).map_err(err)?;
                    let kind = row.columns()[j].type_info().name();
                    let binary = kind.contains("BINARY") || kind.contains("BLOB");
                    if bits[j] {
                        let n = std::str::from_utf8(&raw)
                            .map_err(err)?
                            .parse::<u64>()
                            .map_err(err)?;
                        values.push(n.to_string());
                    } else {
                        values.push(sql_value(&raw, binary)?);
                    }
                }
                let line = format!("({})", values.join(", "));
                if batch > 0 && (batch >= 200 || size.saturating_add(line.len() + 2) > 512 * 1024) {
                    writeln!(writer, ";").map_err(err)?;
                    batch = 0;
                }
                if batch == 0 {
                    write!(writer, "{prefix}").map_err(err)?;
                    size = prefix.len();
                } else {
                    write!(writer, ",\n").map_err(err)?;
                }
                write!(writer, "{line}").map_err(err)?;
                batch += 1;
                size += line.len() + 2;
                rows += 1;
                if last.elapsed() >= Duration::from_millis(250) {
                    let _ = app.emit(
                        "hexora-structure-progress",
                        StructureProgress {
                            job_id: input.job_id.clone(),
                            completed: i,
                            total: input.tables.len(),
                            current: table.clone(),
                            rows: rows.to_string(),
                        },
                    );
                    last = Instant::now();
                }
            }
            drop(stream);
            if batch > 0 {
                writeln!(writer, ";\n").map_err(err)?;
            }
        }
        let _ = app.emit(
            "hexora-structure-progress",
            StructureProgress {
                job_id: input.job_id.clone(),
                completed: i + 1,
                total: input.tables.len(),
                current: table.clone(),
                rows: rows.to_string(),
            },
        );
    }
    if input.include_data {
        (&mut *conn).execute("COMMIT").await.map_err(err)?;
    }
    if input.include_objects {
        write_objects(&mut conn, &mut writer, &input.database, &db, &mode, &job).await?;
    }
    writeln!(writer,"SET FOREIGN_KEY_CHECKS=@HEXORA_OLD_FK;\nSET SESSION SQL_MODE=@HEXORA_OLD_MODE;\nSET TIME_ZONE=@HEXORA_OLD_TZ;").map_err(err)?;
    job.check()?;
    let bytes = writer.finish().map_err(err)?;
    job.check()?;
    std::fs::hard_link(&tmp, target).map_err(err)?;
    Ok(StructureResult {
        tables: input.tables.len(),
        bytes: bytes.to_string(),
        destination: input.destination,
        rows: rows.to_string(),
    })
}

fn sql_value(raw: &[u8], binary: bool) -> Result<String, String> {
    let hex: String = raw.iter().map(|b| format!("{b:02X}")).collect();
    if binary {
        return Ok(format!("X'{hex}'"));
    }
    std::str::from_utf8(raw).map_err(|_| "Invalid UTF-8 in text column".to_string())?;
    Ok(format!("CONVERT(X'{hex}' USING utf8mb4)"))
}

// Object definitions are emitted after table data, so restored triggers do not fire during inserts.
async fn write_objects(
    conn: &mut sqlx::MySqlConnection,
    writer: &mut impl Write,
    database: &str,
    db: &str,
    base_mode: &str,
    job: &super::backup_jobs::Job,
) -> Result<(), String> {
    let catalogs = [
        (
            "FUNCTION",
            "SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=? AND ROUTINE_TYPE='FUNCTION' ORDER BY ROUTINE_NAME",
            2usize,
        ),
        (
            "PROCEDURE",
            "SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=? AND ROUTINE_TYPE='PROCEDURE' ORDER BY ROUTINE_NAME",
            2,
        ),
        (
            "VIEW",
            "SELECT TABLE_NAME FROM information_schema.VIEWS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME",
            1,
        ),
        (
            "TRIGGER",
            "SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=? ORDER BY TRIGGER_NAME",
            2,
        ),
        (
            "EVENT",
            "SELECT EVENT_NAME FROM information_schema.EVENTS WHERE EVENT_SCHEMA=? ORDER BY EVENT_NAME",
            3,
        ),
    ];
    writeln!(writer,"\n-- Schema objects: original definers retained; review dependencies and event schedules before restore.").map_err(err)?;
    for (kind, catalog, index) in catalogs {
        let names: Vec<String> = sqlx::query_scalar(catalog)
            .bind(database)
            .fetch_all(&mut *conn)
            .await
            .map_err(err)?;
        for name in names {
            job.check()?;
            let sql = format!("SHOW CREATE {kind} {db}.{}", quote(&name)?);
            let row = (&mut *conn).fetch_one(sql.as_str()).await.map_err(err)?;
            let ddl: Option<String> = row.try_get_unchecked(index).map_err(err)?;
            let ddl = ddl.ok_or_else(|| {
                format!("Definition unavailable for {kind} {name}; check privileges")
            })?;
            if !ddl.trim_start().to_ascii_uppercase().starts_with("CREATE ") {
                return Err(format!("Unexpected definition for {kind} {name}"));
            }
            if kind != "VIEW" {
                let object_mode: String = row.try_get_unchecked(1).map_err(err)?;
                if !object_mode
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b',')
                {
                    return Err("Unexpected object SQL mode".into());
                }
                writeln!(writer, "SET SESSION SQL_MODE='{object_mode}';").map_err(err)?;
            }
            let mut delimiter = "$$HEXORA$$".to_string();
            while ddl.contains(&delimiter) {
                delimiter.push('$');
            }
            writeln!(writer,"DELIMITER {delimiter}\n{ddl}{delimiter}\nDELIMITER ;\nSET SESSION SQL_MODE='{base_mode}';\n").map_err(err)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn identifier_escaping() {
        assert_eq!(quote("a`b").unwrap(), "`a``b`");
        assert!(quote("").is_err());
        assert!(quote("a\n").is_err());
        assert!(quote(&"a".repeat(65)).is_err());
    }
    #[test]
    fn binary_and_text() {
        assert_eq!(sql_value(&[0, 255], true).unwrap(), "X'00FF'");
        assert_eq!(
            sql_value(b"a'b", false).unwrap(),
            "CONVERT(X'612762' USING utf8mb4)"
        );
        assert!(sql_value(&[255], false).is_err());
    }
}
