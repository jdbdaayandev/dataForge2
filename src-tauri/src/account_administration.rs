//! Dedicated account creation; never route credentials through query history.
use std::time::Duration;
use sqlx::Executor;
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
        (&pool).execute(sql.as_str()).await.map(|_| ())
    }).await;
    match result {
        Ok(Ok(())) => Ok(()),
        Ok(Err(_)) => Err("Account creation failed. Check server permissions, account existence and password policy. Refresh accounts before retrying.".into()),
        Err(_) => Err("Account creation timed out; outcome unknown. Refresh accounts before retrying.".into()),
    }
}

// Legacy servers use SET PASSWORD; modern MySQL uses ALTER USER.
fn password_statement(user: &str, host: &str, password: &str, legacy: bool) -> Result<String, String> {
    statement(user, host, password)?;
    if legacy {
        Ok(format!("SET PASSWORD FOR '{}'@'{}' = PASSWORD('{}')", user, host, password))
    } else {
        Ok(format!("ALTER USER '{}'@'{}' IDENTIFIED BY '{}'", user, host, password))
    }
}

#[tauri::command]
pub async fn database_change_account_password(window: tauri::WebviewWindow, connection_id: String, user: String, host: String, password: String, confirmed: bool) -> Result<(), String> {
    if window.label() != "main" || !confirmed { return Err("Password change requires confirmation in the main window.".into()); }
    statement(&user, &host, &password)?;
    let pool = pool::get(&connection_id).await?;
    let result = tokio::time::timeout(Duration::from_secs(30), async {
        let version: String = sqlx::query_scalar("SELECT VERSION()").fetch_one(&pool).await.map_err(|_| ())?;
        let mut parts = version.split('.');
        let major = parts.next().and_then(|v| v.parse::<u32>().ok()).ok_or(())?;
        let minor = parts.next().and_then(|v| v.parse::<u32>().ok()).ok_or(())?;
        let legacy = version.to_ascii_lowercase().contains("mariadb") || (major, minor) < (5, 7);
        let sql = password_statement(&user, &host, &password, legacy).map_err(|_| ())?;
        (&pool).execute(sql.as_str()).await.map(|_| ()).map_err(|_| ())
    }).await;
    match result {
        Ok(Ok(())) => Ok(()),
        Ok(Err(())) => Err("Password change not confirmed. Check account, permissions, authentication plugin and server password policy.".into()),
        Err(_) => Err("Password change timed out; outcome unknown. Verify before retrying.".into()),
    }
}

// Account names are deliberately restricted to the existing legacy-safe subset.
fn account_literal(user: &str, host: &str) -> Result<String, String> {
    statement(user, host, "ValidationOnly!42")?;
    Ok(format!("'{}'@'{}'", user, host))
}

fn protect_current(current: &str, user: &str, host: &str) -> Result<(), String> {
    let (current_user, current_host) = current.rsplit_once('@').ok_or("Cannot verify authenticated account.")?;
    if current_user == user && current_host.eq_ignore_ascii_case(host) {
        return Err("Cannot rename or delete the authenticated account.".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn database_modify_account(window: tauri::WebviewWindow, connection_id: String, user: String, host: String, new_user: Option<String>, confirmed: bool) -> Result<(), String> {
    if window.label() != "main" || !confirmed { return Err("Account modification requires confirmation in the main window.".into()); }
    let source = account_literal(&user, &host)?;
    let sql = match new_user {
        Some(ref name) => {
            if name == &user { return Err("Choose a different username.".into()); }
            format!("RENAME USER {} TO {}", source, account_literal(name, &host)?)
        },
        None => format!("DROP USER {}", source),
    };
    let pool = pool::get(&connection_id).await?;
    tokio::time::timeout(Duration::from_secs(30), async {
        let mut conn = pool.acquire().await.map_err(|_| "Cannot acquire database connection.".to_string())?;
        let current: String = sqlx::query_scalar("SELECT CURRENT_USER()").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify authenticated account.".to_string())?;
        protect_current(&current, &user, &host)?;
        (&mut *conn).execute(sql.as_str()).await.map(|_| ()).map_err(|_| "Account modification not confirmed. Check permissions, account existence and dependencies. Refresh before retrying.".to_string())
    }).await.map_err(|_| "Account modification timed out; outcome unknown. Refresh before retrying.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn account_modification_guards() {
        assert!(protect_current("root@LOCALHOST", "root", "localhost").is_err());
        assert!(protect_current("root@localhost", "demo", "localhost").is_ok());
        assert!(protect_current("invalid", "demo", "localhost").is_err());
        assert!(account_literal("bad\'", "localhost").is_err());
        assert_eq!(account_literal("demo", "%").unwrap(), "'demo'@'%'");
    }
    #[test] fn password_sql() {
        assert_eq!(password_statement("demo", "localhost", "LongPassword!42", true).unwrap(), "SET PASSWORD FOR 'demo'@'localhost' = PASSWORD('LongPassword!42')");
        assert_eq!(password_statement("demo", "localhost", "LongPassword!42", false).unwrap(), "ALTER USER 'demo'@'localhost' IDENTIFIED BY 'LongPassword!42'");
        assert!(password_statement("demo", "x'", "LongPassword!42", false).is_err());
    }
    #[test] fn valid_account() { assert_eq!(statement("demo", "localhost", "LongPassword!42").unwrap(), "CREATE USER 'demo'@'localhost' IDENTIFIED BY 'LongPassword!42'"); }
    #[test] fn rejects_injection() { for (u,h,p) in [("x'", "localhost", "LongPassword!42"), ("demo", "x';--", "LongPassword!42"), ("demo", "localhost", "LongPassword'42"), ("demo", "localhost", "LongPassword\\42")] { assert!(statement(u,h,p).is_err()); } }
    #[test] fn rejects_short_password() { assert!(statement("demo", "localhost", "short").is_err()); }
}
