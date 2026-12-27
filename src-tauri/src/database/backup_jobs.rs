use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex, OnceLock,
        atomic::{AtomicBool, Ordering},
    },
};
static JOBS: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
fn jobs() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    JOBS.get_or_init(|| Mutex::new(HashMap::new()))
}
pub struct Job {
    id: String,
    flag: Arc<AtomicBool>,
}
impl Job {
    pub fn start(id: &str) -> Result<Self, String> {
        if id.len() != 36 || !id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') {
            return Err("Invalid job ID".into());
        }
        let mut m = jobs().lock().map_err(|_| "Job registry unavailable")?;
        if m.contains_key(id) {
            return Err("Job already running".into());
        }
        let flag = Arc::new(AtomicBool::new(false));
        m.insert(id.into(), flag.clone());
        Ok(Self {
            id: id.into(),
            flag,
        })
    }
    pub fn flag(&self) -> Arc<AtomicBool> {
        self.flag.clone()
    }
    pub fn check(&self) -> Result<(), String> {
        check(&self.flag)
    }
}
impl Drop for Job {
    fn drop(&mut self) {
        if let Ok(mut m) = jobs().lock() {
            m.remove(&self.id);
        }
    }
}
pub fn check(flag: &AtomicBool) -> Result<(), String> {
    if flag.load(Ordering::Acquire) {
        Err("Cancellation requested; operation stopped at a safe checkpoint".into())
    } else {
        Ok(())
    }
}
#[tauri::command]
pub fn backup_job_cancel(job_id: String) -> Result<bool, String> {
    let m = jobs().lock().map_err(|_| "Job registry unavailable")?;
    if let Some(flag) = m.get(&job_id) {
        flag.store(true, Ordering::Release);
        Ok(true)
    } else {
        Ok(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lifecycle() {
        let id = "12345678-1234-1234-1234-123456789abc";
        let job = Job::start(id).unwrap();
        assert!(Job::start(id).is_err());
        assert!(job.check().is_ok());
        assert!(backup_job_cancel(id.into()).unwrap());
        assert!(job.check().is_err());
        drop(job);
        assert!(!backup_job_cancel(id.into()).unwrap());
        assert!(Job::start(id).is_ok());
    }
    #[test]
    fn invalid_id() {
        assert!(Job::start("invalid").is_err());
    }
}
