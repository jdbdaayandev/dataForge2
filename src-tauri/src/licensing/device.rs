//! Installation identity. Never expose the private seed through IPC.
use ed25519_dalek::SigningKey;
use rand_core::OsRng;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::sync::Mutex;
use zeroize::Zeroizing;

static LOCK: Mutex<()> = Mutex::new(());
const SERVICE: &str = "Hexora.Licensing.v1";
const ACCOUNT: &str = "device-ed25519";

#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DeviceIdentity {
    public_key: String,
    pub(super) device_id: String,
}
fn identity(key: &SigningKey) -> DeviceIdentity {
    let public = key.verifying_key().to_bytes();
    DeviceIdentity {
        public_key: hex::encode(public),
        device_id: hex::encode(Sha256::digest(public)),
    }
}
fn decode(value: &str) -> Result<SigningKey, String> {
    let mut seed = Zeroizing::new([0u8; 32]);
    hex::decode_to_slice(value, &mut seed[..])
        .map_err(|_| "Stored device identity is invalid. Contact support.".to_string())?;
    Ok(SigningKey::from_bytes(&seed))
}
pub(super) fn load_or_create() -> Result<DeviceIdentity, String> {
    let _guard = LOCK
        .lock()
        .map_err(|_| "Device identity is unavailable.".to_string())?;
    let entry = keyring::Entry::new(SERVICE, ACCOUNT)
        .map_err(|_| "Credential storage unavailable.".to_string())?;
    match entry.get_password() {
        Ok(value) => Ok(identity(&decode(&Zeroizing::new(value))?)),
        Err(keyring::Error::NoEntry) => {
            let key = SigningKey::generate(&mut OsRng);
            let seed = Zeroizing::new(key.to_bytes());
            let encoded = Zeroizing::new(hex::encode(&seed[..]));
            entry
                .set_password(&encoded)
                .map_err(|_| "Could not save device identity.".to_string())?;
            let saved = Zeroizing::new(
                entry
                    .get_password()
                    .map_err(|_| "Could not verify saved device identity.".to_string())?,
            );
            let actual = identity(&decode(&saved)?);
            if actual != identity(&key) {
                return Err("Device identity changed during initialization. Retry.".into());
            }
            Ok(actual)
        }
        Err(_) => Err("Could not read device identity. Existing identity was not replaced.".into()),
    }
}
#[tauri::command]
pub async fn licensing_device_identity() -> Result<DeviceIdentity, String> {
    tauri::async_runtime::spawn_blocking(load_or_create)
        .await
        .map_err(|_| "Device identity task failed.".to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stable_identity() {
        let a = SigningKey::from_bytes(&[7; 32]);
        assert_eq!(
            identity(&a),
            identity(&decode(&hex::encode([7; 32])).unwrap())
        );
    }
    #[test]
    fn different_keys() {
        assert_ne!(
            identity(&SigningKey::from_bytes(&[7; 32])),
            identity(&SigningKey::from_bytes(&[8; 32]))
        );
    }
    #[test]
    fn invalid_seed() {
        assert!(decode("bad").is_err());
        assert!(decode(&"zz".repeat(32)).is_err());
    }
    #[test]
    fn public_lengths() {
        let i = identity(&SigningKey::from_bytes(&[7; 32]));
        assert_eq!(i.public_key.len(), 64);
        assert_eq!(i.device_id.len(), 64);
    }
}
