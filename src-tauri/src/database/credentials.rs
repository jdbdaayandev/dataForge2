#[cfg(not(target_os = "windows"))]
compile_error!("Phase 3.3 credential storage currently supports Windows only.");

use keyring::{Entry, Error};

const SERVICE: &str = "DataForge.Database";

fn entry(id: &str) -> Result<Entry, String> {
    if id.is_empty()
        || id.len() > 128
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Invalid connection ID.".into());
    }
    Entry::new(SERVICE, id).map_err(|_| "Credential storage is unavailable.".into())
}

pub fn save(id: &str, password: &str) -> Result<(), String> {
    entry(id)?
        .set_password(password)
        .map_err(|_| "Unable to save credential.".into())
}

pub fn load(id: &str) -> Result<Option<String>, String> {
    match entry(id)?.get_password() {
        Ok(password) => Ok(Some(password)),
        Err(Error::NoEntry) => Ok(None),
        Err(_) => Err("Unable to access credential storage.".into()),
    }
}

pub fn remove(id: &str) -> Result<(), String> {
    match entry(id)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(_) => Err("Unable to delete credential.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn invalid_ids_are_rejected() {
        for id in ["", "a/b", "a b", "a\n"] {
            assert!(entry(id).is_err());
        }
        assert!(entry(&"a".repeat(129)).is_err());
    }
}
