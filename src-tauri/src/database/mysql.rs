use super::models::{MysqlConnectionInput, MysqlServerInfo};
use sqlx::ConnectOptions;
use sqlx::{
    Connection, MySqlConnection,
    mysql::{MySqlConnectOptions, MySqlSslMode},
};
use std::time::{Duration, Instant};

pub async fn probe(input: MysqlConnectionInput) -> Result<MysqlServerInfo, String> {
    let options = connection_options(&input)?;
    let timeout = Duration::from_secs(input.timeout_seconds.clamp(1, 60));
    tokio::time::timeout(timeout, async move {
        let started = Instant::now();
        let mut conn = MySqlConnection::connect_with(&options)
            .await
            .map_err(|error| safe_error(error, &input.password))?;
        let version: String = sqlx::query_scalar("SELECT VERSION()")
            .fetch_one(&mut conn)
            .await
            .map_err(|error| safe_error(error, &input.password))?;
        let latency_ms = started.elapsed().as_millis() as u64;
        conn.close()
            .await
            .map_err(|error| safe_error(error, &input.password))?;
        Ok(MysqlServerInfo {
            version,
            latency_ms,
        })
    })
    .await
    .map_err(|_| "Connection timed out.".to_string())?
}

pub(super) fn safe_error(error: sqlx::Error, password: &str) -> String {
    match error {
        sqlx::Error::Database(db) => {
            let code = db.code().unwrap_or_else(|| "unknown".into());
            let message = if password.is_empty() {
                db.message().to_owned()
            } else {
                db.message().replace(password, "[redacted]")
            };
            format!(
                "Database rejected the request (SQLSTATE {}): {}",
                code, message
            )
        }
        sqlx::Error::Io(_) => "Unable to reach the database server.".into(),
        sqlx::Error::Tls(_) => {
            "TLS negotiation failed. Check server certificates and TLS settings.".into()
        }
        sqlx::Error::Protocol(_) => {
            "MySQL protocol negotiation failed. Check server version and authentication plugin."
                .into()
        }
        _ => "MySQL connection failed. Check server configuration.".into(),
    }
}

pub(super) fn connection_options(
    input: &MysqlConnectionInput,
) -> Result<MySqlConnectOptions, String> {
    if input.host.trim().is_empty() || input.username.trim().is_empty() || input.port == 0 {
        return Err("Host, username and a valid port are required.".into());
    }
    let ssl = match input.tls_mode.as_str() {
        "required" => MySqlSslMode::Required,
        "verifyIdentity" => MySqlSslMode::VerifyIdentity,
        "disabled" => MySqlSslMode::Disabled,
        _ => return Err("Invalid TLS mode.".into()),
    };
    let mut options = MySqlConnectOptions::new()
        .host(input.host.trim())
        .port(input.port)
        .username(input.username.trim())
        .ssl_mode(ssl);
    // A passwordless account must not be sent an explicitly empty password.
    if !input.password.is_empty() {
        options = options.password(&input.password);
    }
    Ok(options.disable_statement_logging())
}
