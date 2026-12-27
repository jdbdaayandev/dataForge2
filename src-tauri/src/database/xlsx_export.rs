use futures_util::TryStreamExt;
use serde::{Deserialize, Serialize};
use sqlx::{Column, Executor, Row, TypeInfo, ValueRef};
use std::{
    fs::{File, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};
use zip::{CompressionMethod, ZipWriter, write::SimpleFileOptions};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct XlsxInput {
    connection_id: String,
    database: String,
    table: String,
    columns: Vec<String>,
    destination: String,
    headers: bool,
    job_id: String,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct XlsxProgress {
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
struct Partial(PathBuf);
impl Drop for Partial {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}
pub(super) const MAX_ROWS: u32 = 1_048_576;
const NS: &str = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL: &str = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG: &str = "http://schemas.openxmlformats.org/package/2006/relationships";
fn xml(s: &str) -> Result<String, String> {
    if s.encode_utf16().count() > 32767 {
        return Err("Cell exceeds Excel's 32767-character limit".into());
    }
    let mut out = String::new();
    // Escape literal OOXML escape sequences as well as XML special characters.
    let chars: Vec<char> = s.chars().collect();
    for (i, &c) in chars.iter().enumerate() {
        match c {
            '_' if chars.get(i + 1) == Some(&'x')
                && chars.get(i + 6) == Some(&'_')
                && chars[i + 2..i + 6].iter().all(|c| c.is_ascii_hexdigit()) =>
            {
                out.push_str("_x005F_")
            }
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '\r' => out.push_str("&#13;"),
            c if (c < '\u{20}' && c != '\t' && c != '\n') || c == '\u{fffe}' || c == '\u{ffff}' => {
                out.push_str(&format!("_x{:04X}_", c as u32))
            }
            c => out.push(c),
        }
    }
    Ok(out)
}
fn col(mut n: usize) -> String {
    let mut v = Vec::new();
    while n > 0 {
        n -= 1;
        v.push((b'A' + (n % 26) as u8) as char);
        n /= 26;
    }
    v.iter().rev().collect()
}
pub(super) fn write_row(
    z: &mut ZipWriter<File>,
    n: u32,
    values: &[Option<String>],
) -> Result<(), String> {
    write!(z, "<row r=\"{n}\">").map_err(err)?;
    for (i, value) in values.iter().enumerate() {
        if let Some(v) = value {
            write!(
                z,
                "<c r=\"{}{n}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{}</t></is></c>",
                col(i + 1),
                xml(v)?
            )
            .map_err(err)?;
        }
    }
    z.write_all(b"</row>").map_err(err)
}
fn start(z: &mut ZipWriter<File>, name: &str) -> Result<(), String> {
    z.start_file(
        name,
        SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .large_file(true),
    )
    .map_err(err)
}
fn part(z: &mut ZipWriter<File>, name: &str, body: &str) -> Result<(), String> {
    start(z, name)?;
    z.write_all(body.as_bytes()).map_err(err)
}
pub(super) fn sheet(
    z: &mut ZipWriter<File>,
    n: u32,
    headers: &[Option<String>],
) -> Result<u32, String> {
    start(z, &format!("xl/worksheets/sheet{n}.xml"))?;
    write!(z, "<worksheet xmlns=\"{NS}\"><sheetData>").map_err(err)?;
    if !headers.is_empty() {
        write_row(z, 1, headers)?;
        Ok(1)
    } else {
        Ok(0)
    }
}
pub(super) fn finish_sheet(z: &mut ZipWriter<File>) -> Result<(), String> {
    z.write_all(b"</sheetData></worksheet>").map_err(err)
}
pub(super) fn manifest(z: &mut ZipWriter<File>, n: u32) -> Result<(), String> {
    let mut types = String::from(
        "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>",
    );
    let mut workbook = format!("<workbook xmlns=\"{NS}\" xmlns:r=\"{REL}\"><sheets>");
    let mut rels = format!("<Relationships xmlns=\"{PKG}\">");
    for i in 1..=n {
        types.push_str(&format!("<Override PartName=\"/xl/worksheets/sheet{i}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"));
        workbook.push_str(&format!(
            "<sheet name=\"Data {i}\" sheetId=\"{i}\" r:id=\"rId{i}\"/>"
        ));
        rels.push_str(&format!("<Relationship Id=\"rId{i}\" Type=\"{REL}/worksheet\" Target=\"worksheets/sheet{i}.xml\"/>"));
    }
    types.push_str("</Types>");
    workbook.push_str("</sheets></workbook>");
    rels.push_str("</Relationships>");
    part(z, "[Content_Types].xml", &types)?;
    part(
        z,
        "_rels/.rels",
        &format!(
            "<Relationships xmlns=\"{PKG}\"><Relationship Id=\"rId1\" Type=\"{REL}/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>"
        ),
    )?;
    part(z, "xl/workbook.xml", &workbook)?;
    part(z, "xl/_rels/workbook.xml.rels", &rels)
}
pub async fn export(app: AppHandle, input: XlsxInput) -> Result<XlsxProgress, String> {
    crate::licensing::require(crate::licensing::Feature::AdvancedTransfer).await?;

    if input.columns.is_empty() || input.columns.len() > 16384 {
        return Err("Select 1–16384 columns".into());
    }
    let columns = input
        .columns
        .iter()
        .map(|c| quote(c))
        .collect::<Result<Vec<_>, _>>()?;
    let sql = format!(
        "SELECT {} FROM {}.{}",
        columns.join(", "),
        quote(&input.database)?,
        quote(&input.table)?
    );
    let folder = Path::new(&input.destination);
    if !folder.is_absolute() || !folder.is_dir() {
        return Err("Choose an existing absolute destination folder".into());
    }
    let target = folder.join(format!(
        "table_{}.xlsx",
        input
            .table
            .as_bytes()
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>()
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
        .read(true)
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(err)?;
    let partial = Partial(temp);
    let mut z = ZipWriter::new(file);
    let headers = if input.headers {
        input.columns.iter().cloned().map(Some).collect::<Vec<_>>()
    } else {
        Vec::new()
    };
    let mut sheets = 1;
    let mut row_no = sheet(&mut z, sheets, &headers)?;
    let mut rows = 0u64;
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(err)?;
    conn.close_on_drop();
    let mut stream = (&mut *conn).fetch(sql.as_str());
    let mut last = Instant::now();
    while let Some(row) = tokio::time::timeout(Duration::from_secs(120), stream.try_next())
        .await
        .map_err(|_| "Export stalled for 120 seconds".to_string())?
        .map_err(err)?
    {
        if row_no == MAX_ROWS {
            finish_sheet(&mut z)?;
            sheets += 1;
            row_no = sheet(&mut z, sheets, &headers)?;
        }
        let mut values = Vec::with_capacity(row.len());
        for i in 0..row.len() {
            if row.try_get_raw(i).map_err(err)?.is_null() {
                values.push(None);
                continue;
            }
            let data: Vec<u8> = row.try_get_unchecked(i).map_err(err)?;
            let kind = row.columns()[i].type_info().name();
            let binary = kind.contains("BINARY")
                || kind.contains("BLOB")
                || kind == "BIT"
                || kind == "GEOMETRY";
            values.push(Some(
                match if binary {
                    None
                } else {
                    std::str::from_utf8(&data).ok()
                } {
                    Some(s) => s.to_owned(),
                    None => format!(
                        "0x{}",
                        data.iter().map(|b| format!("{b:02X}")).collect::<String>()
                    ),
                },
            ));
        }
        row_no += 1;
        write_row(&mut z, row_no, &values)?;
        rows += 1;
        if last.elapsed() >= Duration::from_millis(250) {
            let bytes = std::fs::metadata(&partial.0).map(|m| m.len()).unwrap_or(0);
            let _ = app.emit(
                "dataforge-xlsx-progress",
                XlsxProgress {
                    job_id: input.job_id.clone(),
                    rows_processed: rows.to_string(),
                    bytes_processed: bytes.to_string(),
                },
            );
            last = Instant::now();
        }
    }
    drop(stream);
    finish_sheet(&mut z)?;
    manifest(&mut z, sheets)?;
    let file = z.finish().map_err(err)?;
    file.sync_all().map_err(err)?;
    let bytes = file.metadata().map_err(err)?.len();
    drop(file);
    std::fs::hard_link(&partial.0, &target).map_err(err)?;
    Ok(XlsxProgress {
        job_id: input.job_id,
        rows_processed: rows.to_string(),
        bytes_processed: bytes.to_string(),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cell_refs() {
        assert_eq!(col(1), "A");
        assert_eq!(col(27), "AA");
        assert_eq!(col(16384), "XFD");
    }
    #[test]
    fn escaping() {
        assert_eq!(xml("<&\r_x0000_").unwrap(), "&lt;&amp;&#13;_x005F_x0000_");
        assert!(xml(&"a".repeat(32768)).is_err());
    }
}
