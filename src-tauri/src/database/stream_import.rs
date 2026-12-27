use serde::{Deserialize, Serialize};
use sqlx::{MySql, QueryBuilder, Row};
use std::{
    collections::{HashMap, HashSet},
    io::Read,
    sync::{
        Arc, Mutex, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
};
use tauri::Emitter;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Source {
    path: String,
    delimiter: String,
    headers: bool,
}
#[derive(Serialize)]
pub struct Preview {
    columns: Vec<String>,
    rows: Vec<Vec<String>>,
    note: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Input {
    source: Source,
    connection_id: String,
    database: String,
    table: String,
    columns: Vec<String>,
    indices: Vec<usize>,
    expected_columns: Vec<String>,
    job_id: String,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    job_id: String,
    processed: u64,
    total: u64,
    bytes_read: u64,
    bytes_total: u64,
}
static JOBS: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
fn jobs() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    JOBS.get_or_init(|| Mutex::new(HashMap::new()))
}
struct Guard(String);
impl Drop for Guard {
    fn drop(&mut self) {
        if let Ok(mut j) = jobs().lock() {
            j.remove(&self.0);
        }
    }
}
pub fn cancel(id: String) -> Result<bool, String> {
    let j = jobs().lock().map_err(|_| "Job registry unavailable")?;
    Ok(j.get(&id)
        .map(|f| {
            f.store(true, Ordering::SeqCst);
            true
        })
        .unwrap_or(false))
}
pub async fn pick() -> Result<Option<String>, String> {
    Ok(rfd::AsyncFileDialog::new()
        .add_filter("CSV", &["csv"])
        .pick_file()
        .await
        .map(|f| f.path().to_string_lossy().into_owned()))
}
// Limit individual records before the CSV parser can allocate without bound.
struct Limited {
    file: std::fs::File,
    count: usize,
    state: u8,
    delimiter: u8,
}
impl Read for Limited {
    fn read(&mut self, b: &mut [u8]) -> std::io::Result<usize> {
        let n = self.file.read(b)?;
        if n == 0 && self.state == 2 {
            return Err(std::io::Error::new(
                std::io::ErrorKind::InvalidData,
                "Unclosed CSV quote",
            ));
        }
        for &c in &b[..n] {
            self.count += 1;
            if self.count > 8 * 1024 * 1024 {
                return Err(std::io::Error::new(
                    std::io::ErrorKind::InvalidData,
                    "CSV record exceeds 8 MiB",
                ));
            }
            match self.state {
                2 => {
                    if c == b'"' {
                        self.state = 3;
                    }
                }
                3 => {
                    if c == b'"' {
                        self.state = 2;
                    } else if c == self.delimiter {
                        self.state = 0;
                    } else if c == b'\n' || c == b'\r' {
                        self.state = 0;
                        self.count = 0;
                    } else {
                        return Err(std::io::Error::new(
                            std::io::ErrorKind::InvalidData,
                            "Invalid quoted CSV field",
                        ));
                    }
                }
                _ => {
                    if c == b'"' {
                        if self.state != 0 {
                            return Err(std::io::Error::new(
                                std::io::ErrorKind::InvalidData,
                                "Unexpected CSV quote",
                            ));
                        }
                        self.state = 2;
                    } else if c == self.delimiter {
                        self.state = 0;
                    } else if c == b'\n' || c == b'\r' {
                        self.state = 0;
                        self.count = 0;
                    } else {
                        self.state = 1;
                    }
                }
            }
        }
        Ok(n)
    }
}
fn reader(s: &Source) -> Result<(csv::Reader<Limited>, u64), String> {
    let d = match s.delimiter.as_str() {
        "," => b',',
        ";" => b';',
        "\t" => b'\t',
        _ => return Err("Invalid delimiter".into()),
    };
    let file = std::fs::File::open(&s.path).map_err(|e| e.to_string())?;
    let size = file.metadata().map_err(|e| e.to_string())?.len();
    let r = csv::ReaderBuilder::new()
        .delimiter(d)
        .has_headers(s.headers)
        .from_reader(Limited {
            file,
            count: 0,
            state: 0,
            delimiter: d,
        });
    Ok((r, size))
}
fn columns(r: &mut csv::Reader<Limited>, headers: bool) -> Result<Vec<String>, String> {
    let h = r.headers().map_err(|e| e.to_string())?;
    if h.is_empty() || h.len() > 512 {
        return Err("Invalid CSV column count".into());
    }
    Ok(if headers {
        h.iter().map(str::to_owned).collect()
    } else {
        (1..=h.len()).map(|i| format!("Column {i}")).collect()
    })
}
pub async fn preview(s: Source) -> Result<Preview, String> {
    tokio::task::spawn_blocking(move||{let(mut r,_)=reader(&s)?;let columns=columns(&mut r,s.headers)?;let mut rows=Vec::new();for rec in r.records().take(100){let rec=rec.map_err(|e|e.to_string())?;rows.push(rec.iter().map(|v|v.chars().take(1000).collect()).collect());}Ok(Preview{columns,rows,note:"Streaming preview; sample values may be shortened. Empty fields remain empty strings.".into()})}).await.map_err(|e|e.to_string())?
}
fn ident(s: &str) -> Result<String, String> {
    if s.is_empty() || s.chars().count() > 64 || s.chars().any(char::is_control) {
        return Err("Invalid identifier".into());
    }
    Ok(format!("`{}`", s.replace('`', "``")))
}
pub async fn run(app: tauri::AppHandle, input: Input) -> Result<Progress, String> {
    crate::licensing::require(crate::licensing::Feature::AdvancedTransfer).await?;

    let flag = Arc::new(AtomicBool::new(false));
    {
        let mut j = jobs().lock().map_err(|_| "Job registry unavailable")?;
        if j.contains_key(&input.job_id) {
            return Err("Duplicate job".into());
        }
        j.insert(input.job_id.clone(), flag.clone());
    }
    let _guard = Guard(input.job_id.clone());
    let width = input.columns.len();
    if width == 0
        || width > 512
        || width != input.indices.len()
        || input.columns.iter().collect::<HashSet<_>>().len() != width
        || input.indices.iter().collect::<HashSet<_>>().len() != width
        || input
            .indices
            .iter()
            .any(|i| *i >= input.expected_columns.len())
    {
        return Err("Invalid mapping".into());
    }
    let table = format!("{}.{}", ident(&input.database)?, ident(&input.table)?);
    let cols = input
        .columns
        .iter()
        .map(|s| ident(s))
        .collect::<Result<Vec<_>, _>>()?
        .join(",");
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    conn.close_on_drop();
    let mut tx = sqlx::Connection::begin(&mut *conn)
        .await
        .map_err(|e| e.to_string())?;
    let result:Result<Progress,String>=async {
 sqlx::query(&format!("SELECT 1 FROM {table} LIMIT 0")).execute(&mut *tx).await.map_err(|e|e.to_string())?;
 let engine:Option<String>=sqlx::query_scalar("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME=?").bind(&input.database).bind(&input.table).fetch_optional(&mut *tx).await.map_err(|e|e.to_string())?.flatten();if !engine.as_deref().is_some_and(|e|e.eq_ignore_ascii_case("InnoDB")){return Err("Only InnoDB tables supported".into())}
 let triggers:i64=sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA=? AND EVENT_OBJECT_TABLE=?").bind(&input.database).bind(&input.table).fetch_one(&mut *tx).await.map_err(|e|e.to_string())?;if triggers>0{return Err("Tables with visible triggers are not supported".into())}
 let mode:String=sqlx::query("SELECT @@SESSION.sql_mode AS mode").fetch_one(&mut *tx).await.map_err(|e|e.to_string())?.try_get("mode").map_err(|e|e.to_string())?;if !mode.split(',').any(|s|s=="STRICT_ALL_TABLES"||s=="STRICT_TRANS_TABLES"){return Err("Strict SQL mode required".into())}
 let (send,mut recv)=tokio::sync::mpsc::channel::<Result<(Vec<Vec<String>>,u64,u64),String>>(2);let indices=input.indices.clone();let expected=input.expected_columns.clone();let source=input.source;let worker_flag=flag.clone();
 let worker=tokio::task::spawn_blocking(move||{let result:Result<(),String>=(||{let(mut r,size)=reader(&source)?;if columns(&mut r,source.headers)?!=expected{return Err("Source columns changed".into())}let mut batch=Vec::new();let mut bytes=0;let mut rec=csv::StringRecord::new();while r.read_record(&mut rec).map_err(|e|e.to_string())?{if worker_flag.load(Ordering::SeqCst){return Err("Cancelled".into())}let row:Vec<String>=indices.iter().map(|i|rec[*i].to_owned()).collect();let len:usize=row.iter().map(|v|v.len()).sum();if !batch.is_empty()&&(batch.len()>=200.min(60000/width)||bytes+len>1024*1024){send.blocking_send(Ok((std::mem::take(&mut batch),r.position().byte(),size))).map_err(|_|"Receiver closed")?;bytes=0;}bytes+=len;batch.push(row);}if !batch.is_empty(){send.blocking_send(Ok((batch,size,size))).map_err(|_|"Receiver closed")?;}Ok(())})();if let Err(e)=result{let _=send.blocking_send(Err(e));}});
 let mut p=Progress{job_id:input.job_id.clone(),processed:0,total:0,bytes_read:0,bytes_total:0};while let Some(item)=recv.recv().await{if flag.load(Ordering::SeqCst){return Err("Cancelled".into())}let(rows,pos,size)=item?;let mut q=QueryBuilder::<MySql>::new(format!("INSERT INTO {table} ({cols}) "));q.push_values(&rows,|mut b,row|{for v in row{b.push_bind(v.as_str());}});let result=q.build().execute(&mut *tx).await.map_err(|e|format!("Batch starting at record {}: {e}",p.processed+1))?;if result.rows_affected()!=rows.len() as u64{return Err("Unexpected affected rows".into())}p.processed+=rows.len() as u64;p.bytes_read=pos;p.bytes_total=size;let _=app.emit("dataforge-stream-import-progress",p.clone());}worker.await.map_err(|e|e.to_string())?;if p.processed==0{return Err("No records".into())}if flag.load(Ordering::SeqCst){return Err("Cancelled".into())}p.total=p.processed;Ok(p)
 }.await;
    match result {
        Ok(p) => {
            tx.commit()
                .await
                .map_err(|e| format!("Commit not confirmed: {e}; verify before retrying"))?;
            Ok(p)
        }
        Err(e) => match tx.rollback().await {
            Ok(()) => Err(format!("{e}; transaction rolled back")),
            Err(r) => Err(format!("{e}; rollback not confirmed: {r}")),
        },
    }
}
