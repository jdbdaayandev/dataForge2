//! Signed license verification foundation. No production trust key is configured yet.
use super::Plan;
use ed25519_dalek::{Signature, VerifyingKey};
use serde::Deserialize;

const MAX_PAYLOAD: usize = 8192;
const MAX_OFFLINE: u64 = 30 * 86400;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Claims {
    version: u32,
    issuer: String,
    product: String,
    license_id: String,
    key_id: String,
    pub(super) plan: Plan,
    device_id: String,
    issued_at: u64,
    pub(super) expires_at: u64,
    pub(super) offline_until: u64,
}

/// Call only with a trusted, locally pinned verification key and locally obtained device ID.
/// Never accept either from an activation response or frontend IPC.
#[allow(dead_code)] // Wired into activation in a subsequent phase.
pub(super) fn authenticate(
    payload_hex: &str,
    signature_hex: &str,
    trusted_key: &VerifyingKey,
    trusted_key_id: &str,
    local_device_id: &str,
) -> Result<Claims, &'static str> {
    if payload_hex.len() > MAX_PAYLOAD * 2 || signature_hex.len() != 128 {
        return Err("Invalid license envelope");
    }
    let payload = hex::decode(payload_hex).map_err(|_| "Invalid payload encoding")?;
    let signature_bytes = hex::decode(signature_hex).map_err(|_| "Invalid signature encoding")?;
    let signature = Signature::from_slice(&signature_bytes).map_err(|_| "Invalid signature")?;
    trusted_key
        .verify_strict(&payload, &signature)
        .map_err(|_| "Invalid license signature")?;
    let claims: Claims = serde_json::from_slice(&payload).map_err(|_| "Invalid license claims")?;
    if claims.version != 1
        || claims.issuer != "hexora-licensing"
        || claims.product != "hexora"
        || claims.key_id != trusted_key_id
        || claims.license_id.is_empty()
        || claims.license_id.len() > 128
        || claims.plan == Plan::Community
    {
        return Err("Unsupported license claims");
    }
    if local_device_id.len() != 64
        || !local_device_id.bytes().all(|b| b.is_ascii_hexdigit())
        || claims.device_id != local_device_id
    {
        return Err("License belongs to another device");
    }
    if claims.offline_until > claims.expires_at
        || claims.offline_until <= claims.issued_at
        || claims.offline_until - claims.issued_at > MAX_OFFLINE
    {
        return Err("License expired or invalid validity period");
    }
    Ok(claims)
}

#[derive(Debug, PartialEq, Eq)]
pub(super) enum Validity {
    Active,
    Expired,
    RevalidationRequired,
    ClockInvalid,
}
impl Claims {
    pub(super) fn validity(&self, now: u64) -> Validity {
        if now < self.issued_at {
            Validity::ClockInvalid
        } else if now >= self.expires_at {
            Validity::Expired
        } else if now >= self.offline_until {
            Validity::RevalidationRequired
        } else {
            Validity::Active
        }
    }
}
pub(super) fn verify(
    payload_hex: &str,
    signature_hex: &str,
    key: &VerifyingKey,
    key_id: &str,
    device_id: &str,
    now: u64,
) -> Result<Claims, &'static str> {
    let claims = authenticate(payload_hex, signature_hex, key, key_id, device_id)?;
    if claims.validity(now) != Validity::Active {
        return Err("License is not currently valid");
    }
    Ok(claims)
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    use serde_json::{Value, json};
    fn claims() -> Value {
        json!({"version":1,"issuer":"hexora-licensing","product":"hexora","license_id":"test-license","key_id":"test-key","plan":"professional","device_id":"ab".repeat(32),"issued_at":100,"expires_at":1000,"offline_until":900})
    }
    fn check(value: Value, now: u64, device: &str) -> bool {
        let key = SigningKey::from_bytes(&[42; 32]); // Test only; never trusted in production.
        let bytes = serde_json::to_vec(&value).unwrap();
        verify(
            &hex::encode(&bytes),
            &hex::encode(key.sign(&bytes).to_bytes()),
            &key.verifying_key(),
            "test-key",
            device,
            now,
        )
        .is_ok()
    }
    #[test]
    fn valid() {
        assert!(check(claims(), 200, &"ab".repeat(32)));
    }
    #[test]
    fn wrong_device() {
        assert!(!check(claims(), 200, &"cd".repeat(32)));
    }
    #[test]
    fn expired() {
        assert!(!check(claims(), 1000, &"ab".repeat(32)));
    }
    #[test]
    fn offline_expired() {
        assert!(!check(claims(), 900, &"ab".repeat(32)));
    }
    #[test]
    fn future_issue() {
        assert!(!check(claims(), 99, &"ab".repeat(32)));
    }
    #[test]
    fn wrong_product() {
        let mut c = claims();
        c["product"] = json!("other");
        assert!(!check(c, 200, &"ab".repeat(32)));
    }
    #[test]
    fn excessive_offline() {
        let mut c = claims();
        c["expires_at"] = json!(4000000);
        c["offline_until"] = json!(3000000);
        assert!(!check(c, 200, &"ab".repeat(32)));
    }
    #[test]
    fn tampered() {
        let key = SigningKey::from_bytes(&[42; 32]);
        let bytes = serde_json::to_vec(&claims()).unwrap();
        let sig = key.sign(&bytes);
        let mut c = claims();
        c["plan"] = json!("team");
        assert!(
            verify(
                &hex::encode(serde_json::to_vec(&c).unwrap()),
                &hex::encode(sig.to_bytes()),
                &key.verifying_key(),
                "test-key",
                &"ab".repeat(32),
                200
            )
            .is_err()
        );
    }
    #[test]
    fn wrong_signer() {
        let key = SigningKey::from_bytes(&[42; 32]);
        let other = SigningKey::from_bytes(&[43; 32]);
        let bytes = serde_json::to_vec(&claims()).unwrap();
        assert!(
            verify(
                &hex::encode(&bytes),
                &hex::encode(other.sign(&bytes).to_bytes()),
                &key.verifying_key(),
                "test-key",
                &"ab".repeat(32),
                200
            )
            .is_err()
        );
    }
    #[test]
    fn unknown_claim() {
        let mut c = claims();
        c["extra"] = json!(true);
        assert!(!check(c, 200, &"ab".repeat(32)));
    }
    #[test]
    fn lifecycle_boundaries() {
        let key = SigningKey::from_bytes(&[42; 32]);
        let bytes = serde_json::to_vec(&claims()).unwrap();
        let c = authenticate(
            &hex::encode(&bytes),
            &hex::encode(key.sign(&bytes).to_bytes()),
            &key.verifying_key(),
            "test-key",
            &"ab".repeat(32),
        )
        .unwrap();
        assert_eq!(c.validity(99), Validity::ClockInvalid);
        assert_eq!(c.validity(100), Validity::Active);
        assert_eq!(c.validity(899), Validity::Active);
        assert_eq!(c.validity(900), Validity::RevalidationRequired);
        assert_eq!(c.validity(1000), Validity::Expired);
    }
}
