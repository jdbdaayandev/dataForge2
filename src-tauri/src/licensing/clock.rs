//! Best-effort persistent high-water mark, not a trusted offline clock.
use std::sync::Mutex;
const SERVICE: &str = "Hexora.Licensing.v1";
const ACCOUNT: &str = "clock-high-water-v1";
static LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, PartialEq, Eq)]
pub(super) enum ClockError {
    Rollback,
    Unavailable,
}
fn decode(bytes: &[u8]) -> Result<u64, ClockError> {
    let raw: [u8; 8] = bytes.try_into().map_err(|_| ClockError::Unavailable)?;
    let value = u64::from_be_bytes(raw);
    if value == 0 {
        return Err(ClockError::Unavailable);
    }
    Ok(value)
}
fn effective(previous: u64, now: u64) -> Result<u64, ClockError> {
    // Allow small clock corrections, but never extend validity using them.
    if now.saturating_add(120) < previous {
        return Err(ClockError::Rollback);
    }
    Ok(previous.max(now))
}
fn entry() -> Result<keyring::Entry, ClockError> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| ClockError::Unavailable)
}
fn persist(entry: &keyring::Entry, value: u64) -> Result<(), ClockError> {
    let bytes = value.to_be_bytes();
    entry
        .set_secret(&bytes)
        .map_err(|_| ClockError::Unavailable)?;
    let saved = entry.get_secret().map_err(|_| ClockError::Unavailable)?;
    if decode(&saved)? != value {
        return Err(ClockError::Unavailable);
    }
    Ok(())
}
/// Missing state is fail-closed. Only future authenticated online activation may initialize it.
pub(super) fn observe(now: u64) -> Result<u64, ClockError> {
    let _guard = LOCK.lock().map_err(|_| ClockError::Unavailable)?;
    let entry = entry()?;
    let previous = decode(&entry.get_secret().map_err(|_| ClockError::Unavailable)?)?;
    let value = effective(previous, now)?;
    if value != previous {
        persist(&entry, value)?;
    }
    Ok(value)
}
/// Reserved for authenticated online activation with a fresh signed server timestamp.
/// Caller must verify freshness and device binding before calling. Never expose via IPC.
#[allow(dead_code)]
pub(super) fn initialize_online(server_time: u64) -> Result<(), ClockError> {
    let _guard = LOCK.lock().map_err(|_| ClockError::Unavailable)?;
    if server_time == 0 {
        return Err(ClockError::Unavailable);
    }
    persist(&entry()?, server_time)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn forward() {
        assert_eq!(effective(1000, 1100), Ok(1100));
    }
    #[test]
    fn small_correction() {
        assert_eq!(effective(1000, 880), Ok(1000));
    }
    #[test]
    fn rollback() {
        assert_eq!(effective(1000, 879), Err(ClockError::Rollback));
    }
    #[test]
    fn malformed() {
        assert_eq!(decode(&[1, 2]), Err(ClockError::Unavailable));
    }
    #[test]
    fn zero() {
        assert_eq!(decode(&[0; 8]), Err(ClockError::Unavailable));
    }
    #[test]
    fn roundtrip() {
        assert_eq!(decode(&1000u64.to_be_bytes()), Ok(1000));
    }
}
