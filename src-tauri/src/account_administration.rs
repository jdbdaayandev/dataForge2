//! Dedicated account creation; never route credentials through query history.
use std::time::Duration;
use crate::database::pool;

fn statement(user: &str, host: &str, password: &str) -> Result<String, String> {
    // Conservative common subset for older MySQL and MariaDB releases.
    if user.is_empty() || user.len() > 16 || !user.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') {
        return Err("Username must contain 1–16 ASCII letters, digits, underscores or hyphens.".into());
    }
    if host.is_empty() || host.len() > 60 || !host.bytes().all(|b| b.is_ascii_alphanumeric() || b".-_:%".contains(&b)) {
        return Err("Invalid account host.".into());
    }
    // No SQL escaping ambiguity, regardless of NO_BACKSLASH_ESCAPES.
    if !(12..=128).contains(&password.len()) || !password.bytes().all(|b| (33..=126).contains(&b) && b != b'\'' && b != b'\\') {
        return Err("Password must contain 12–128 printable ASCII characters, excluding spaces, single quotes and backslashes.".into());
    }
    Ok(format!("CREATE USER '{}'@'{}' IDENTIFIED BY '{}'", user, host, password))
}

#[tauri::command]
pub async fn database_create_account(window: tauri::WebviewWindow, connection_id: String, user: String, host: String, password: String, confirm_wildcard: bool) -> Result<(), String> {
    if window.label() != "main" { return Err("Account creation is unavailable in this window.".into()); }
    if (host.contains('%') || host.contains('_')) && !confirm_wildcard { return Err("Confirm the wildcard host before creating this account.".into()); }
    let sql = statement(&user, &host, &password)?;
    let pool = pool::get(&connection_id).await?;
    // SQLx statement logging must be disabled in connection_options.
    // Use text protocol for legacy CREATE USER compatibility.
    let result = tokio::time::timeout(Duration::from_secs(30), async {
        sqlx::raw_sql(&sql).execute(&pool).await.map(|_| ())
    }).await;
    match result {
        Ok(Ok(())) => Ok(()),
        Ok(Err(_)) => Err("Account creation failed. Check server permissions, account existence and password policy. Refresh accounts before retrying.".into()),
        Err(_) => Err("Account creation timed out; outcome unknown. Refresh accounts before retrying.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn valid_account() { assert_eq!(statement("demo", "localhost", "LongPassword!42").unwrap(), "CREATE USER 'demo'@'localhost' IDENTIFIED BY 'LongPassword!42'"); }
    #[test] fn rejects_injection() { for (u,h,p) in [("x'", "localhost", "LongPassword!42"), ("demo", "x';--", "LongPassword!42"), ("demo", "localhost", "LongPassword'42"), ("demo", "localhost", "LongPassword\\42")] { assert!(statement(u,h,p).is_err()); } }
    #[test] fn rejects_short_password() { assert!(statement("demo", "localhost", "short").is_err()); }
}
