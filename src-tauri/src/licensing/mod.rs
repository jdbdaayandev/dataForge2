//! Local entitlement foundation. Paid claims must never be accepted from IPC.
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Plan {
    Community,
    Professional,
    Team,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Feature {
    SqlEditor,
    TableManagement,
    BasicGuardian,
    AdvancedTransfer,
    BackupRestore,
    Synchronization,
    AdvancedGuardian,
    TeamManagement,
}

const FEATURES: [Feature; 8] = [
    Feature::SqlEditor,
    Feature::TableManagement,
    Feature::BasicGuardian,
    Feature::AdvancedTransfer,
    Feature::BackupRestore,
    Feature::Synchronization,
    Feature::AdvancedGuardian,
    Feature::TeamManagement,
];
fn allows(plan: Plan, feature: Feature) -> bool {
    match feature {
        Feature::SqlEditor | Feature::TableManagement | Feature::BasicGuardian => true,
        Feature::TeamManagement => plan == Plan::Team,
        _ => matches!(plan, Plan::Professional | Plan::Team),
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseStatus {
    schema_version: u32,
    plan: Plan,
    state: &'static str,
    activation_available: bool,
    enforcement_enabled: bool,
    entitlements: Vec<Feature>,
    expires_at: Option<u64>,
    offline_until: Option<u64>,
}
fn community_status() -> LicenseStatus {
    let plan = Plan::Community;
    LicenseStatus {
        schema_version: 1,
        plan,
        state: "unactivated",
        activation_available: false,
        enforcement_enabled: !cfg!(debug_assertions),
        entitlements: FEATURES
            .iter()
            .copied()
            .filter(|f| allows(plan, *f))
            .collect(),
        expires_at: None,
        offline_until: None,
    }
}
// No production key is shipped in this milestone. Never accept a key from IPC.
fn trusted_key() -> Option<(ed25519_dalek::VerifyingKey, &'static str)> {
    None
}
fn lifecycle(claims: signature::Claims, now: u64) -> LicenseStatus {
    use signature::Validity;
    let mut status = community_status();
    status.expires_at = Some(claims.expires_at);
    status.offline_until = Some(claims.offline_until);
    status.state = match claims.validity(now) {
        Validity::Active => {
            status.plan = claims.plan;
            "active"
        }
        Validity::Expired => "expired",
        Validity::RevalidationRequired => "revalidationRequired",
        Validity::ClockInvalid => "clockInvalid",
    };
    status.entitlements = FEATURES
        .iter()
        .copied()
        .filter(|f| allows(status.plan, *f))
        .collect();
    status
}
fn unavailable(state: &'static str) -> LicenseStatus {
    let mut status = community_status();
    status.state = state;
    status
}
fn current_status() -> LicenseStatus {
    let Some((key, key_id)) = trusted_key() else {
        return community_status();
    };
    let Ok(now) = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH) else {
        return unavailable("clockInvalid");
    };
    let Ok(device) = device::load_or_create() else {
        return unavailable("unavailable");
    };
    match storage::load_authenticated(&key, key_id, &device.device_id) {
        Ok(Some(claims)) => match clock::observe(now.as_secs()) {
            Ok(effective_now) => lifecycle(claims, effective_now),
            Err(clock::ClockError::Rollback) => unavailable("clockInvalid"),
            Err(clock::ClockError::Unavailable) => unavailable("revalidationRequired"),
        },
        Ok(None) => community_status(),
        Err(_) => unavailable("unavailable"),
    }
}
#[tauri::command]
pub async fn licensing_status() -> LicenseStatus {
    tauri::async_runtime::spawn_blocking(current_status)
        .await
        .unwrap_or_else(|_| unavailable("unavailable"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn community_has_basic_safety() {
        assert!(allows(Plan::Community, Feature::BasicGuardian));
    }
    #[test]
    fn community_cannot_claim_paid_features() {
        assert!(!allows(Plan::Community, Feature::Synchronization));
    }
    #[test]
    fn professional_has_sync_not_team() {
        assert!(allows(Plan::Professional, Feature::Synchronization));
        assert!(!allows(Plan::Professional, Feature::TeamManagement));
    }
    #[test]
    fn team_has_all() {
        assert!(FEATURES.iter().all(|f| allows(Plan::Team, *f)));
    }
    #[test]
    fn default_is_unactivated() {
        let s = community_status();
        assert_eq!(s.plan, Plan::Community);
        assert!(!s.activation_available);
        assert_eq!(s.enforcement_enabled, !cfg!(debug_assertions));
    }
}

pub(crate) mod device;

mod signature;

mod storage;

mod entitlement;
pub(crate) use entitlement::require;

mod clock;
