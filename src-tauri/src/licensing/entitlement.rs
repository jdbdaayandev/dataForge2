//! Backend authorization; never trust frontend plan claims.
use super::{Feature, Plan, allows, current_status};

fn permitted(plan: Plan, feature: Feature, development: bool) -> bool {
    development || allows(plan, feature)
}

pub(crate) async fn require(feature: Feature) -> Result<(), String> {
    if cfg!(debug_assertions) {
        return Ok(());
    }
    let status = tauri::async_runtime::spawn_blocking(current_status)
        .await
        .map_err(|_| "License verification unavailable".to_string())?;
    if permitted(status.plan, feature, false) {
        Ok(())
    } else {
        Err("This operation requires an active Hexora paid license.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn community_denied() {
        assert!(!permitted(Plan::Community, Feature::Synchronization, false));
    }
    #[test]
    fn professional_allowed() {
        assert!(permitted(
            Plan::Professional,
            Feature::Synchronization,
            false
        ));
    }
    #[test]
    fn debug_allowed() {
        assert!(permitted(Plan::Community, Feature::Synchronization, true));
    }
    #[test]
    fn basic_allowed() {
        assert!(permitted(Plan::Community, Feature::BasicGuardian, false));
    }
    #[test]
    fn team_only() {
        assert!(!permitted(
            Plan::Professional,
            Feature::TeamManagement,
            false
        ));
    }
}
