//! Internal storage foundation. No IPC accepts a license or trust key.
//! Activation must supply a pinned server key and locally derived device ID.
#![allow(dead_code)] // Activation integration follows in a later phase.
use super::signature::{Claims, authenticate, verify};
use ed25519_dalek::VerifyingKey;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use zeroize::Zeroizing;

const SERVICE: &str = "Hexora.Licensing.v1";
const ACCOUNT: &str = "signed-license-v1";
// Windows generic credential blob limit. Store bytes, not UTF-16 password text.
const MAX_BYTES: usize = 2560;
static LOCK: Mutex<()> = Mutex::new(());

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Envelope {
    pub(super) payload_hex: String,
    pub(super) signature_hex: String,
}

fn encode(envelope: &Envelope) -> Result<Zeroizing<Vec<u8>>, &'static str> {
    let bytes =
        Zeroizing::new(serde_json::to_vec(envelope).map_err(|_| "Invalid license envelope")?);
    if bytes.len() > MAX_BYTES {
        return Err("License exceeds credential storage limit");
    }
    Ok(bytes)
}
fn decode(bytes: &[u8]) -> Result<Envelope, &'static str> {
    if bytes.is_empty() || bytes.len() > MAX_BYTES {
        return Err("Invalid stored license size");
    }
    serde_json::from_slice(bytes).map_err(|_| "Invalid stored license envelope")
}
fn entry() -> Result<keyring::Entry, &'static str> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| "License credential storage unavailable")
}

/// Only call from trusted Rust activation code after deriving the device ID locally.
pub(super) fn save_verified(
    envelope: &Envelope,
    key: &VerifyingKey,
    key_id: &str,
    device_id: &str,
    now: u64,
) -> Result<Claims, &'static str> {
    let _guard = LOCK.lock().map_err(|_| "License storage unavailable")?;
    let bytes = encode(envelope)?;
    let claims = verify(
        &envelope.payload_hex,
        &envelope.signature_hex,
        key,
        key_id,
        device_id,
        now,
    )?;
    let entry = entry()?;
    entry
        .set_secret(&bytes)
        .map_err(|_| "Could not save license")?;
    let saved = Zeroizing::new(
        entry
            .get_secret()
            .map_err(|_| "Could not confirm saved license")?,
    );
    if saved.as_slice() != bytes.as_slice() {
        return Err("Stored license changed during save");
    }
    Ok(claims)
}

/// Never treat existence of a credential as proof of entitlement.
pub(super) fn load_authenticated(
    key: &VerifyingKey,
    key_id: &str,
    device_id: &str,
) -> Result<Option<Claims>, &'static str> {
    let _guard = LOCK.lock().map_err(|_| "License storage unavailable")?;
    let bytes = match entry()?.get_secret() {
        Ok(bytes) => Zeroizing::new(bytes),
        Err(keyring::Error::NoEntry) => return Ok(None),
        Err(_) => return Err("Could not read stored license"),
    };
    let envelope = decode(&bytes)?;
    authenticate(
        &envelope.payload_hex,
        &envelope.signature_hex,
        key,
        key_id,
        device_id,
    )
    .map(Some)
}

/// Local removal only; server-side device deactivation is a separate operation.
pub(super) fn clear() -> Result<(), &'static str> {
    let _guard = LOCK.lock().map_err(|_| "License storage unavailable")?;
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("Could not remove stored license"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn envelope_round_trip() {
        let e = Envelope {
            payload_hex: "abcd".into(),
            signature_hex: "ab".repeat(64),
        };
        let decoded = decode(&encode(&e).unwrap()).unwrap();
        assert_eq!(decoded.payload_hex, e.payload_hex);
        assert_eq!(decoded.signature_hex, e.signature_hex);
    }
    #[test]
    fn oversized_rejected() {
        let e = Envelope {
            payload_hex: "a".repeat(MAX_BYTES),
            signature_hex: "ab".repeat(64),
        };
        assert!(encode(&e).is_err());
        assert!(decode(&vec![0; MAX_BYTES + 1]).is_err());
    }
    #[test]
    fn malformed_rejected() {
        assert!(decode(b"not json").is_err());
    }
    #[test]
    fn unknown_field_rejected() {
        assert!(decode(br#"{"payload_hex":"ab","signature_hex":"cd","plan":"team"}"#).is_err());
    }
}
