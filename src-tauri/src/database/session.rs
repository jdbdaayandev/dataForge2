use super::{compatibility::ServerCompatibility, pool};
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSnapshot {
    pub state: &'static str,
    pub version: Option<String>,
    pub size: u32,
    pub idle: usize,
    pub compatibility: Option<ServerCompatibility>,
}

pub async fn inspect(id: &str) -> Result<SessionSnapshot, String> {
    let status = pool::status(id).await?;
    let compatibility = status
        .version
        .as_deref()
        .map(super::compatibility::classify);
    let state = if !status.connected {
        "disconnected"
    } else if pool::health(id).await.is_ok() {
        "connected"
    } else {
        "unavailable"
    };
    let latest = pool::status(id).await?;
    if !latest.connected {
        return Ok(SessionSnapshot {
            state: "disconnected",
            version: None,
            size: 0,
            idle: 0,
            compatibility: None,
        });
    }
    Ok(SessionSnapshot {
        state,
        version: status.version,
        size: latest.size,
        idle: latest.idle,
        compatibility,
    })
}
