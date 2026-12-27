use serde::Serialize;
use std::{fs, io::Read, path::Path};
use tauri::AppHandle;
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreSource {
    path: String,
    bytes: String,
    compressed: bool,
}
#[tauri::command]
pub async fn restore_pick(app: AppHandle) -> Result<Option<String>, String> {
    let root = super::workspace::root(&app)?.join("Backups");
    let file = rfd::AsyncFileDialog::new()
        .set_directory(root)
        .add_filter("SQL backups", &["sql", "gz"])
        .pick_file()
        .await;
    file.map(|f| {
        f.path()
            .to_str()
            .map(str::to_owned)
            .ok_or_else(|| "Invalid Unicode path".to_string())
    })
    .transpose()
}
#[tauri::command]
pub async fn restore_inspect(path: String) -> Result<RestoreSource, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let p = Path::new(&path);
        if !p.is_absolute() {
            return Err("Choose an absolute file path".into());
        }
        let lower = path.to_ascii_lowercase();
        let compressed = lower.ends_with(".sql.gz");
        if !compressed && !lower.ends_with(".sql") {
            return Err("Select a .sql or .sql.gz file".into());
        }
        let mut file = fs::File::open(p).map_err(|e| e.to_string())?;
        let meta = file.metadata().map_err(|e| e.to_string())?;
        if !meta.is_file() || meta.len() == 0 {
            return Err("Backup must be a nonempty regular file".into());
        }
        let mut header = [0u8; 2];
        let n = file.read(&mut header).map_err(|e| e.to_string())?;
        if compressed && (n != 2 || header != [0x1f, 0x8b]) {
            return Err("Invalid gzip signature".into());
        }
        if !compressed && n == 2 && header == [0x1f, 0x8b] {
            return Err("Compressed file must end in .sql.gz".into());
        }
        Ok(RestoreSource {
            path,
            bytes: meta.len().to_string(),
            compressed,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

use serde::Deserialize;
use sqlx::Executor;
use std::io::{BufRead, BufReader};
use std::time::Duration;
use tauri::Emitter;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreInput {
    connection_id: String,
    database: String,
    path: String,
    job_id: String,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreProgress {
    job_id: String,
    statements: u64,
}
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
// Only the table-only Hexora dump format is supported in this milestone.
fn reader(path: &str) -> Result<Box<dyn BufRead + Send>, String> {
    let file = fs::File::open(path).map_err(err)?;
    if path.to_ascii_lowercase().ends_with(".sql.gz") {
        Ok(Box::new(BufReader::new(flate2::read::MultiGzDecoder::new(
            file,
        ))))
    } else {
        Ok(Box::new(BufReader::new(file)))
    }
}
fn next_statement(r: &mut dyn BufRead) -> Result<Option<String>, String> {
    let mut out = Vec::new();
    let mut quote = 0u8;
    let mut escaped = false;
    loop {
        let buf = r.fill_buf().map_err(err)?;
        if buf.is_empty() {
            return if out.iter().all(|b: &u8| b.is_ascii_whitespace()) {
                Ok(None)
            } else {
                Err("Incomplete SQL statement".into())
            };
        }
        let b = buf[0];
        r.consume(1);
        if out.len() >= 64 * 1024 * 1024 {
            return Err("Statement exceeds 64 MiB".into());
        }
        if quote == 0 && out.is_empty() && b == b'-' {
            let mut line = Vec::new();
            (&mut *r)
                .take(65536)
                .read_until(b'\n', &mut line)
                .map_err(err)?;
            if line.first() != Some(&b'-') || line.last() != Some(&b'\n') {
                return Err("Unsupported comment".into());
            }
            out.clear();
            continue;
        }
        if out.is_empty() && b.is_ascii_whitespace() {
            continue;
        }
        out.push(b);
        if quote != 0 {
            if escaped {
                escaped = false;
            } else if b == b'\\' && quote != b'`' {
                escaped = true;
            } else if b == quote {
                quote = 0;
            }
            continue;
        }
        if matches!(b, b'\'' | b'"' | b'`') {
            quote = b;
            continue;
        }
        if b == b';' {
            return String::from_utf8(out)
                .map(|s| Some(s.trim().to_owned()))
                .map_err(err);
        }
    }
}
fn allowed(s: &str) -> bool {
    let u = s.to_ascii_uppercase();
    if u.starts_with("SET SESSION SQL_MODE='") {
        return !u.contains("NO_BACKSLASH_ESCAPES")
            && !u.contains("ANSI_QUOTES")
            && u.trim_end_matches(';')
                .trim_end_matches('\'')
                .strip_prefix("SET SESSION SQL_MODE='")
                .is_some_and(|v| {
                    v.bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b',')
                });
    }
    if [
        "SET NAMES UTF8MB4;",
        "SET @HEXORA_OLD_TZ=@@SESSION.TIME_ZONE;",
        "SET TIME_ZONE='+00:00';",
        "SET @HEXORA_OLD_MODE=@@SESSION.SQL_MODE;",
        "SET @HEXORA_OLD_FK=@@SESSION.FOREIGN_KEY_CHECKS;",
        "SET FOREIGN_KEY_CHECKS=0;",
        "SET FOREIGN_KEY_CHECKS=@HEXORA_OLD_FK;",
        "SET SESSION SQL_MODE=@HEXORA_OLD_MODE;",
        "SET TIME_ZONE=@HEXORA_OLD_TZ;",
    ]
    .contains(&u.as_str())
    {
        return true;
    }
    u.starts_with("CREATE TABLE `") || u.starts_with("INSERT INTO `")
}
fn footer_code(s: &str) -> u8 {
    match s.to_ascii_uppercase().as_str() {
        "SET FOREIGN_KEY_CHECKS=@HEXORA_OLD_FK;" => 1,
        "SET SESSION SQL_MODE=@HEXORA_OLD_MODE;" => 2,
        "SET TIME_ZONE=@HEXORA_OLD_TZ;" => 3,
        _ => 0,
    }
}
fn complete_footer(tail: &[u8]) -> bool {
    tail == [1, 2, 3]
}
fn open_dump(path: &str) -> Result<Box<dyn BufRead + Send>, String> {
    let mut r = reader(path)?;
    let mut header = String::new();
    r.as_mut().take(128).read_line(&mut header).map_err(err)?;
    if header.trim_end() != "-- Hexora SQL backup" {
        return Err("Only trusted Hexora backups are supported".into());
    }
    Ok(r)
}
#[tauri::command]
pub async fn restore_execute(app: AppHandle, input: RestoreInput) -> Result<u64, String> {
    let job = super::backup_jobs::Job::start(&input.job_id)?;
    restore_inspect(input.path.clone()).await?;
    if input.database.is_empty()
        || input.database.chars().count() > 64
        || input.database.chars().any(char::is_control)
        || ["mysql", "information_schema", "performance_schema", "sys"]
            .contains(&input.database.to_ascii_lowercase().as_str())
    {
        return Err("Invalid destination database".into());
    }
    let path = input.path.clone();
    let flag = job.flag();
    // Preflight the entire stream, including gzip checksum, before writing anything.
    let mut r =
        tauri::async_runtime::spawn_blocking(move || -> Result<Box<dyn BufRead + Send>, String> {
            let mut r = open_dump(&path)?;
            let mut creates = 0;
            let mut tail = Vec::new();
            while let Some(s) = next_statement(&mut *r)? {
                super::backup_jobs::check(&flag)?;
                if !allowed(&s) {
                    return Err(
                        "Unsupported SQL: use a table-only Hexora backup without schema objects"
                            .into(),
                    );
                }
                if s.starts_with("CREATE TABLE ") {
                    creates += 1;
                }
                tail.push(footer_code(&s));
                if tail.len() > 3 {
                    tail.remove(0);
                }
            }
            if !complete_footer(&tail) {
                return Err("Incomplete backup: missing session restoration footer".into());
            }
            if creates == 0 {
                return Err("A structure backup is required".into());
            }
            open_dump(&path)
        })
        .await
        .map_err(err)??;
    job.check()?;
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(err)?;
    conn.close_on_drop();
    let count:i64=sqlx::query_scalar("SELECT (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=?) + (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=?) + (SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA=?)").bind(&input.database).bind(&input.database).bind(&input.database).fetch_one(&mut *conn).await.map_err(err)?;
    if count != 0 {
        return Err("Restore requires an empty database".into());
    }
    let db = format!("USE `{}`", input.database.replace('`', "``"));
    (&mut *conn).execute(db.as_str()).await.map_err(err)?;
    let mut n = 0u64;
    loop {
        job.check()
            .map_err(|e| format!("{e}; {n} statements executed; destination may be partial"))?;
        let (returned, statement) = tauri::async_runtime::spawn_blocking(move || {
            let s = next_statement(&mut *r);
            (r, s)
        })
        .await
        .map_err(err)?;
        r = returned;
        let Some(s) = statement? else { break };
        job.check()
            .map_err(|e| format!("{e}; {n} statements executed; destination may be partial"))?;
        if !allowed(&s) {
            return Err("Unsupported statement; restore may be partial".into());
        }
        tokio::time::timeout(Duration::from_secs(300), (&mut *conn).execute(s.as_str()))
            .await
            .map_err(|_| {
                format!("Restore timed out after {n} statements; destination may be partial")
            })?
            .map_err(|e| {
                format!("Restore failed after {n} statements; destination may be partial: {e}")
            })?;
        n += 1;
        let _ = app.emit(
            "hexora-restore-progress",
            RestoreProgress {
                job_id: input.job_id.clone(),
                statements: n,
            },
        );
    }
    Ok(n)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;
    #[test]
    fn quoted_semicolons() {
        let mut r=Cursor::new(b"-- comment\nCREATE TABLE `a;b` (`x` VARCHAR(20) DEFAULT 'a;b');\nINSERT INTO `a;b` VALUES ('it''s; fine');");
        assert!(
            next_statement(&mut r)
                .unwrap()
                .unwrap()
                .starts_with("CREATE TABLE")
        );
        assert!(
            next_statement(&mut r)
                .unwrap()
                .unwrap()
                .starts_with("INSERT INTO")
        );
        assert!(next_statement(&mut r).unwrap().is_none());
    }
    #[test]
    fn truncated_statement() {
        assert!(next_statement(&mut Cursor::new(b"INSERT INTO `a` VALUES ('x'")).is_err());
    }
    #[test]
    fn unsupported_commands() {
        for s in [
            "DROP TABLE `a`;",
            "USE `other`;",
            "DELIMITER $$",
            "SET GLOBAL sql_mode='';",
        ] {
            assert!(!allowed(s));
        }
    }
    #[test]
    fn footer_required() {
        assert!(complete_footer(&[1, 2, 3]));
        assert!(!complete_footer(&[0, 1, 2]));
        assert!(!complete_footer(&[1, 3, 2]));
        assert!(!complete_footer(&[]));
    }
    #[test]
    fn footer_mapping() {
        assert_eq!(footer_code("SET FOREIGN_KEY_CHECKS=@HEXORA_OLD_FK;"), 1);
        assert_eq!(footer_code("SET SESSION SQL_MODE=@HEXORA_OLD_MODE;"), 2);
        assert_eq!(footer_code("SET TIME_ZONE=@HEXORA_OLD_TZ;"), 3);
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlFileInput {
    connection_id: String,
    database: String,
    path: String,
    job_id: String,
    #[serde(default)]
    continue_on_error: bool,
    #[serde(default = "default_encoding")]
    encoding: String,
}
fn default_encoding() -> String {
    "utf-8".into()
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SqlFileProgress {
    job_id: String,
    statements: u64,
    total: u64,
    failed: u64,
    message: String,
}
// Separate parser: the strict Hexora Restore parser remains unchanged.
struct ScriptReader {
    r: Box<dyn BufRead + Send>,
    delimiter: Vec<u8>,
}
impl ScriptReader {
    fn peek(&mut self) -> Result<Option<u8>, String> {
        Ok(self.r.fill_buf().map_err(err)?.first().copied())
    }
    fn byte(&mut self) -> Result<Option<u8>, String> {
        let b = self.peek()?;
        if b.is_some() {
            self.r.consume(1);
        }
        Ok(b)
    }
    fn next(&mut self) -> Result<Option<String>, String> {
        let mut out = Vec::new();
        let mut quote = 0;
        let mut escape = false;
        while let Some(b) = self.byte()? {
            if out.len() >= 64 * 1024 * 1024 {
                return Err("Statement exceeds 64 MiB".into());
            }
            if quote != 0 {
                out.push(b);
                if escape {
                    escape = false;
                } else if b == b'\\' && quote != b'`' {
                    escape = true;
                } else if b == quote {
                    if self.peek()? == Some(b) {
                        self.byte()?;
                        out.push(b);
                    } else {
                        quote = 0;
                    }
                }
                continue;
            }
            if out.is_empty() && b.is_ascii_whitespace() {
                continue;
            }
            if b == b'#' || (b == b'-' && self.peek()? == Some(b'-')) {
                if b == b'-' {
                    self.byte()?;
                    if !self.peek()?.map_or(true, |v| v.is_ascii_whitespace()) {
                        out.extend_from_slice(b"--");
                        continue;
                    }
                }
                while let Some(c) = self.byte()? {
                    if c == b'\n' {
                        break;
                    }
                }
                if !out.is_empty() {
                    out.push(b' ');
                }
                continue;
            }
            if b == b'/' && self.peek()? == Some(b'*') {
                self.byte()?;
                if matches!(self.peek()?, Some(b'!' | b'M' | b'+')) {
                    return Err("Executable or optimizer comments are not supported yet".into());
                }
                loop {
                    match self.byte()? {
                        Some(b'*') if self.peek()? == Some(b'/') => {
                            self.byte()?;
                            break;
                        }
                        Some(_) => {}
                        None => return Err("Unclosed SQL comment".into()),
                    }
                }
                if !out.is_empty() {
                    out.push(b' ');
                }
                continue;
            }
            out.push(b);
            if out.len() == 10
                && out[..9].eq_ignore_ascii_case(b"DELIMITER")
                && b.is_ascii_whitespace()
            {
                let mut line = Vec::new();
                while let Some(c) = self.byte()? {
                    if c == b'\n' {
                        break;
                    }
                    if line.len() >= 64 {
                        return Err("Delimiter too long".into());
                    }
                    line.push(c);
                }
                let d = String::from_utf8(line).map_err(err)?;
                let d = d.trim();
                if d.is_empty()
                    || d.len() > 16
                    || !d
                        .bytes()
                        .all(|v| matches!(v, b';' | b'$' | b'/' | b'|' | b'@' | b'~' | b'^' | b'%'))
                    || d.contains("/*")
                {
                    return Err("Unsupported delimiter".into());
                }
                self.delimiter = d.as_bytes().to_vec();
                out.clear();
                continue;
            }
            if matches!(b, b'\'' | b'"' | b'`') {
                quote = b;
                continue;
            }
            if out.ends_with(&self.delimiter) {
                out.truncate(out.len() - self.delimiter.len());
                let s = String::from_utf8(out).map_err(err)?;
                if s.trim().is_empty() {
                    out = Vec::new();
                    continue;
                }
                return Ok(Some(s.trim().to_owned()));
            }
        }
        if quote != 0 || !out.iter().all(|b| b.is_ascii_whitespace()) {
            return Err("Incomplete SQL statement or missing delimiter".into());
        }
        Ok(None)
    }
}
fn detect_script_encoding(sample: &[u8]) -> &'static encoding_rs::Encoding {
    if let Some((enc, _)) = encoding_rs::Encoding::for_bom(sample) {
        return enc;
    }
    let mut detector = chardetng::EncodingDetector::new();
    detector.feed(sample, false);
    detector.guess(None, true)
}
#[tauri::command]
pub async fn sql_file_detect_encoding(path: String) -> Result<String, String> {
    let source = restore_inspect(path.clone()).await?;
    if source.compressed {
        return Err("Select a plain SQL file".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut sample = Vec::new();
        fs::File::open(path)
            .map_err(err)?
            .take(65536)
            .read_to_end(&mut sample)
            .map_err(err)?;
        Ok(if sample.starts_with(&[0xef, 0xbb, 0xbf]) {
            "UTF-8 with BOM".to_string()
        } else {
            detect_script_encoding(&sample).name().to_string()
        })
    })
    .await
    .map_err(err)?
}
// Bounded streaming conversion for strict ISO-8859-1 and ASCII.
struct SingleByteReader<R> {
    inner: R,
    pending: Option<u8>,
    ascii: bool,
}
impl<R: Read> Read for SingleByteReader<R> {
    fn read(&mut self, out: &mut [u8]) -> std::io::Result<usize> {
        if out.is_empty() {
            return Ok(0);
        }
        let mut n = 0;
        if let Some(b) = self.pending.take() {
            out[0] = b;
            n = 1;
        }
        while n < out.len() {
            let mut b = [0];
            if self.inner.read(&mut b)? == 0 {
                break;
            }
            if b[0] < 128 {
                out[n] = b[0];
                n += 1;
            } else if self.ascii {
                return Err(std::io::Error::new(
                    std::io::ErrorKind::InvalidData,
                    "Non-ASCII byte in ASCII file",
                ));
            } else {
                out[n] = 0xc0 | (b[0] >> 6);
                n += 1;
                let tail = 0x80 | (b[0] & 63);
                if n < out.len() {
                    out[n] = tail;
                    n += 1;
                } else {
                    self.pending = Some(tail);
                }
            }
        }
        Ok(n)
    }
}
// Explicit BOM mode requires a UTF-8 signature; ordinary UTF-8 accepts either form.
fn select_script_encoding(
    sample: &[u8],
    encoding: &str,
) -> Result<&'static encoding_rs::Encoding, String> {
    use encoding_rs::Encoding;
    let selected = match encoding {
        "auto" => detect_script_encoding(sample),
        "utf-8-bom" => {
            if !sample.starts_with(&[0xef, 0xbb, 0xbf]) {
                return Err("UTF-8 with BOM selected, but the file has no UTF-8 BOM. Select UTF-8 or Auto Detect.".into());
            }
            encoding_rs::UTF_8
        }
        _ => Encoding::for_label(encoding.as_bytes())
            .ok_or_else(|| "Unsupported encoding".to_string())?,
    };
    if let Some((bom, _)) = Encoding::for_bom(sample) {
        if bom != selected {
            return Err("Selected encoding conflicts with file BOM".into());
        }
    }
    Ok(selected)
}
fn script_reader(path: &str, encoding: &str) -> Result<ScriptReader, String> {
    use encoding_rs::Encoding;
    let mut file = fs::File::open(path).map_err(err)?;
    let mut sample = Vec::new();
    (&mut file)
        .take(65536)
        .read_to_end(&mut sample)
        .map_err(err)?;
    if matches!(encoding, "latin1-strict" | "ascii-strict") {
        if Encoding::for_bom(&sample).is_some() {
            return Err("Selected encoding conflicts with file BOM".into());
        }
        let reader = SingleByteReader {
            inner: BufReader::new(fs::File::open(path).map_err(err)?),
            pending: None,
            ascii: encoding == "ascii-strict",
        };
        return Ok(ScriptReader {
            r: Box::new(BufReader::new(reader)),
            delimiter: vec![b';'],
        });
    }
    let selected = select_script_encoding(&sample, encoding)?;
    let file = fs::File::open(path).map_err(err)?;
    let decoder = encoding_rs_io::DecodeReaderBytesBuilder::new()
        .encoding(Some(selected))
        .strip_bom(true)
        .build(file);
    Ok(ScriptReader {
        r: Box::new(BufReader::new(decoder)),
        delimiter: vec![b';'],
    })
}
// Trusted scripts only; not an authorization boundary.
fn script_allowed(s: &str) -> bool {
    let u = s
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_uppercase();
    [
        "INSERT INTO ",
        "UPDATE ",
        "DELETE FROM ",
        "CREATE TABLE ",
        "ALTER TABLE ",
        "DROP TABLE ",
        "TRUNCATE TABLE ",
        "REPLACE INTO ",
        "CREATE PROCEDURE ",
        "CREATE FUNCTION ",
        "CREATE TRIGGER ",
        "CREATE VIEW ",
        "DROP PROCEDURE ",
        "DROP FUNCTION ",
        "DROP TRIGGER ",
        "DROP VIEW ",
    ]
    .iter()
    .any(|p| u.starts_with(*p))
        && !u.contains("INTO OUTFILE")
        && !u.contains("INTO DUMPFILE")
        && !u.contains('�')
}
#[tauri::command]
pub async fn sql_file_execute(app: AppHandle, input: SqlFileInput) -> Result<u64, String> {
    let job = super::backup_jobs::Job::start(&input.job_id)?;
    let source = restore_inspect(input.path.clone()).await?;
    if source.compressed {
        return Err("Select a plain SQL file".into());
    }
    if input.database.is_empty()
        || input.database.chars().count() > 64
        || input.database.chars().any(char::is_control)
        || ["mysql", "information_schema", "performance_schema", "sys"]
            .contains(&input.database.to_ascii_lowercase().as_str())
    {
        return Err("Invalid destination database".into());
    }
    let path = input.path.clone();
    let flag = job.flag();
    let encoding = input.encoding.clone();
    let (mut r, total) =
        tauri::async_runtime::spawn_blocking(move || -> Result<(ScriptReader, u64), String> {
            let mut r = script_reader(&path, &encoding)?;
            let mut n = 0;
            while let Some(s) = r.next()? {
                super::backup_jobs::check(&flag)?;
                if !script_allowed(&s) {
                    return Err(format!(
                        "Unsupported SQL at statement {}. No statements executed.",
                        n + 1
                    ));
                }
                n += 1;
            }
            if n == 0 {
                return Err("No SQL statements found".into());
            }
            Ok((script_reader(&path, &encoding)?, n))
        })
        .await
        .map_err(err)??;
    job.check()?;
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(err)?;
    conn.close_on_drop();
    let db = format!("USE `{}`", input.database.replace('`', "``"));
    (&mut *conn).execute(db.as_str()).await.map_err(err)?;
    let mode: String = sqlx::query_scalar("SELECT @@SESSION.sql_mode")
        .fetch_one(&mut *conn)
        .await
        .map_err(err)?;
    if mode.contains("ANSI_QUOTES") || mode.contains("NO_BACKSLASH_ESCAPES") {
        return Err("Unsupported session SQL mode".into());
    }
    let mut n = 0u64;
    let mut failed = 0u64;
    let _ = app.emit(
        "hexora-sql-file-progress",
        SqlFileProgress {
            job_id: input.job_id.clone(),
            statements: 0,
            total,
            failed,
            message: "Preflight completed".into(),
        },
    );
    loop {
        job.check()
            .map_err(|e| format!("{e}; {n} statements completed; changes may be partial"))?;
        let (returned, statement) = tauri::async_runtime::spawn_blocking(move || {
            let s = r.next();
            (r, s)
        })
        .await
        .map_err(err)?;
        r = returned;
        let Some(s) = statement? else { break };
        job.check()?;
        if !script_allowed(&s) {
            return Err(format!(
                "Unsupported statement after {n} completed; changes may be partial"
            ));
        }
        let result =
            tokio::time::timeout(Duration::from_secs(300), (&mut *conn).execute(s.as_str()))
                .await
                .map_err(|_| format!("Timed out after {n} statements; changes may be partial"))?;
        let message = match result {
            Ok(_) => "Statement completed".to_string(),
            Err(e) => {
                if !input.continue_on_error || !matches!(&e, sqlx::Error::Database(_)) {
                    return Err(format!(
                        "Statement {} failed; changes may be partial: {e}",
                        n + 1
                    ));
                }
                failed += 1;
                format!("Statement {} failed (server rejected statement)", n + 1)
            }
        };
        n += 1;
        let _ = app.emit(
            "hexora-sql-file-progress",
            SqlFileProgress {
                job_id: input.job_id.clone(),
                statements: n,
                total,
                failed,
                message,
            },
        );
    }
    Ok(n - failed)
}

#[cfg(test)]
mod script_tests {
    #[test]
    fn utf8_bom_modes() {
        use super::*;
        let bom = b"\xef\xbb\xbfSELECT 1;";
        let plain = b"SELECT 1;";
        assert_eq!(
            select_script_encoding(bom, "utf-8-bom").unwrap(),
            encoding_rs::UTF_8
        );
        assert!(select_script_encoding(plain, "utf-8-bom").is_err());
        assert_eq!(
            select_script_encoding(plain, "utf-8").unwrap(),
            encoding_rs::UTF_8
        );
        assert_eq!(
            select_script_encoding(bom, "utf-8").unwrap(),
            encoding_rs::UTF_8
        );
        assert_eq!(
            select_script_encoding(bom, "auto").unwrap(),
            encoding_rs::UTF_8
        );
        assert!(select_script_encoding(bom, "windows-1252").is_err());
        assert!(select_script_encoding(b"\xff\xfeS\x00", "utf-8").is_err());
    }

    #[test]
    fn strict_latin1() {
        use super::*;
        let mut r = SingleByteReader {
            inner: std::io::Cursor::new(vec![0x80, 0xe9]),
            pending: None,
            ascii: false,
        };
        let mut result = String::new();
        r.read_to_string(&mut result).unwrap();
        assert_eq!(result, "\u{80}é");
    }
    #[test]
    fn strict_ascii() {
        use super::*;
        let mut r = SingleByteReader {
            inner: std::io::Cursor::new(vec![0xe9]),
            pending: None,
            ascii: true,
        };
        let mut result = Vec::new();
        assert!(r.read_to_end(&mut result).is_err());
    }
    use super::*;
    fn parser(s: &str) -> ScriptReader {
        ScriptReader {
            r: Box::new(std::io::Cursor::new(s.as_bytes().to_vec())),
            delimiter: vec![b';'],
        }
    }
    #[test]
    fn routine_delimiter() {
        let mut p = parser(
            "DELIMITER $$\nCREATE PROCEDURE p() BEGIN SELECT 'a;$$'; END$$\nDELIMITER ;\nINSERT INTO t VALUES (1);",
        );
        assert!(p.next().unwrap().unwrap().ends_with("END"));
        assert!(p.next().unwrap().unwrap().starts_with("INSERT"));
        assert!(p.next().unwrap().is_none());
    }
    #[test]
    fn ordinary_comments() {
        let mut p = parser("# comment\nINSERT /* comment ; */ INTO t VALUES ('a--b');");
        assert!(p.next().unwrap().unwrap().contains("'a--b'"));
    }
    #[test]
    fn executable_comment_rejected() {
        assert!(parser("/*!40101 SET NAMES utf8 */;").next().is_err());
    }
    #[test]
    fn missing_delimiter() {
        assert!(parser("INSERT INTO t VALUES (1)").next().is_err());
    }
}
