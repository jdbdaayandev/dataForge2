//! Authenticated encryption for workspace snapshots. Key stored in Windows Credential Manager.
use aes_gcm::{
    Aes256Gcm, Nonce,
    aead::{Aead, KeyInit, OsRng, rand_core::RngCore},
};
use keyring::{Entry, Error};
use std::sync::Mutex;
const MAX: usize = 4 * 1024 * 1024;
static KEY_LOCK: Mutex<()> = Mutex::new(());
fn cipher(create: bool) -> Result<Aes256Gcm, String> {
    let _guard = KEY_LOCK.lock().map_err(|_| "Recovery key unavailable")?;
    let entry = Entry::new("DataForge.WorkspaceRecovery", "aes256-v1")
        .map_err(|_| "Recovery key unavailable")?;
    let key = match entry.get_secret() {
        Ok(key) => key,
        Err(Error::NoEntry) if create => {
            let mut key = vec![0u8; 32];
            OsRng.fill_bytes(&mut key);
            entry
                .set_secret(&key)
                .map_err(|_| "Cannot save recovery key")?;
            key
        }
        _ => return Err("Recovery key unavailable".into()),
    };
    Aes256Gcm::new_from_slice(&key).map_err(|_| "Invalid recovery key".into())
}
#[tauri::command]
pub async fn draft_encrypt(
    window: tauri::WebviewWindow,
    plaintext: String,
) -> Result<Vec<u8>, String> {
    if window.label() != "main" || plaintext.len() > MAX {
        return Err("Recovery request rejected".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let cipher = cipher(true)?;
        let mut nonce = [0u8; 12];
        OsRng.fill_bytes(&mut nonce);
        let encrypted = cipher
            .encrypt(Nonce::from_slice(&nonce), plaintext.as_bytes())
            .map_err(|_| "Recovery encryption failed")?;
        let mut result = nonce.to_vec();
        result.extend(encrypted);
        Ok(result)
    })
    .await
    .map_err(|_| "Recovery worker failed".to_string())?
}
#[tauri::command]
pub async fn draft_decrypt(
    window: tauri::WebviewWindow,
    ciphertext: Vec<u8>,
) -> Result<String, String> {
    if window.label() != "main" || ciphertext.len() < 28 || ciphertext.len() > MAX + 28 {
        return Err("Recovery request rejected".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let cipher = cipher(false)?;
        let plaintext = cipher
            .decrypt(Nonce::from_slice(&ciphertext[..12]), &ciphertext[12..])
            .map_err(|_| "Recovery authentication failed")?;
        String::from_utf8(plaintext).map_err(|_| "Invalid recovery snapshot".into())
    })
    .await
    .map_err(|_| "Recovery worker failed".to_string())?
}
