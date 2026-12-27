use super::pool;
use serde::Serialize;

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerCompatibility {
    pub raw_version: String,
    pub family: &'static str,
    pub major: Option<u32>,
    pub minor: Option<u32>,
    pub patch: Option<u32>,
    pub target_version: bool,
}

pub(super) fn classify(raw: &str) -> ServerCompatibility {
    let maria = raw.to_ascii_lowercase().contains("mariadb");
    let version = if maria {
        raw.strip_prefix("5.5.5-").unwrap_or(raw)
    } else {
        raw
    };
    let mut parts = version.split('.');
    let major = parts.next().and_then(|s| s.parse::<u32>().ok());
    let minor = parts.next().and_then(|s| s.parse::<u32>().ok());
    let patch = parts
        .next()
        .and_then(|s| s.split(|c: char| !c.is_ascii_digit()).next())
        .and_then(|s| s.parse::<u32>().ok());
    let family = if maria {
        "mariadb"
    } else if major.is_some() && minor.is_some() {
        "mysqlCompatible"
    } else {
        "unknown"
    };
    let target_version = match (maria, major, minor, patch) {
        (true, Some(10), Some(1..), Some(_)) | (true, Some(11..), Some(_), Some(_)) => true,
        (false, Some(5), Some(6 | 7), Some(_)) | (false, Some(8), Some(_), Some(_)) => true,
        _ => false,
    };
    ServerCompatibility {
        raw_version: raw.into(),
        family,
        major,
        minor,
        patch,
        target_version,
    }
}

pub async fn inspect(id: &str) -> Result<ServerCompatibility, String> {
    let pool = pool::get(id).await?;
    let version: String = tokio::time::timeout(
        std::time::Duration::from_secs(5),
        sqlx::query_scalar("SELECT VERSION()").fetch_one(&pool),
    )
    .await
    .map_err(|_| "Version detection timed out.".to_string())?
    .map_err(|_| "Unable to read database server version.".to_string())?;
    Ok(classify(&version))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn legacy_maria() {
        let v = classify("10.1.38-MariaDB");
        assert_eq!(v.family, "mariadb");
        assert_eq!(v.patch, Some(38));
        assert!(v.target_version);
    }
    #[test]
    fn maria_prefix() {
        let v = classify("5.5.5-10.11.6-MariaDB");
        assert_eq!(v.major, Some(10));
        assert_eq!(v.minor, Some(11));
    }
    #[test]
    fn mysql_targets() {
        for s in ["5.6.51", "5.7.44-log", "8.0.36", "8.4.0"] {
            assert!(classify(s).target_version);
        }
    }
    #[test]
    fn unknown() {
        assert!(!classify("unknown").target_version);
        assert!(!classify("5.5.62").target_version);
        assert!(!classify("8.0.bad").target_version);
    }
}
