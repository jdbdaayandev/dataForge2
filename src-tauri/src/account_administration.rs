//! Dedicated account creation; never route credentials through query history.
use crate::database::pool;
use sqlx::Executor;
use std::time::Duration;

fn statement(user: &str, host: &str, password: &str) -> Result<String, String> {
    // Conservative common subset for older MySQL and MariaDB releases.
    if user.is_empty()
        || user.len() > 16
        || !user
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return Err(
            "Username must contain 1–16 ASCII letters, digits, underscores or hyphens.".into(),
        );
    }
    if host.is_empty()
        || host.len() > 60
        || !host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b".-_:%".contains(&b))
    {
        return Err("Invalid account host.".into());
    }
    // No SQL escaping ambiguity, regardless of NO_BACKSLASH_ESCAPES.
    if !(12..=128).contains(&password.len())
        || !password
            .bytes()
            .all(|b| (33..=126).contains(&b) && b != b'\'' && b != b'\\')
    {
        return Err("Password must contain 12–128 printable ASCII characters, excluding spaces, single quotes and backslashes.".into());
    }
    Ok(format!(
        "CREATE USER '{}'@'{}' IDENTIFIED BY '{}'",
        user, host, password
    ))
}

#[tauri::command]
pub async fn database_create_account(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
    password: String,
    confirm_wildcard: bool,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Account creation is unavailable in this window.".into());
    }
    if (host.contains('%') || host.contains('_')) && !confirm_wildcard {
        return Err("Confirm the wildcard host before creating this account.".into());
    }
    let sql = statement(&user, &host, &password)?;
    let pool = pool::get(&connection_id).await?;
    // SQLx statement logging must be disabled in connection_options.
    // Use text protocol for legacy CREATE USER compatibility.
    let result = tokio::time::timeout(Duration::from_secs(30), async {
        (&pool).execute(sql.as_str()).await.map(|_| ())
    })
    .await;
    match result {
        Ok(Ok(())) => Ok(()),
        Ok(Err(_)) => Err("Account creation failed. Check server permissions, account existence and password policy. Refresh accounts before retrying.".into()),
        Err(_) => Err("Account creation timed out; outcome unknown. Refresh accounts before retrying.".into()),
    }
}

// Legacy servers use SET PASSWORD; modern MySQL uses ALTER USER.
fn password_statement(
    user: &str,
    host: &str,
    password: &str,
    legacy: bool,
) -> Result<String, String> {
    statement(user, host, password)?;
    if legacy {
        Ok(format!(
            "SET PASSWORD FOR '{}'@'{}' = PASSWORD('{}')",
            user, host, password
        ))
    } else {
        Ok(format!(
            "ALTER USER '{}'@'{}' IDENTIFIED BY '{}'",
            user, host, password
        ))
    }
}

#[tauri::command]
pub async fn database_change_account_password(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
    password: String,
    confirmed: bool,
) -> Result<(), String> {
    if window.label() != "main" || !confirmed {
        return Err("Password change requires confirmation in the main window.".into());
    }
    statement(&user, &host, &password)?;
    let pool = pool::get(&connection_id).await?;
    let result = tokio::time::timeout(Duration::from_secs(30), async {
        let version: String = sqlx::query_scalar("SELECT VERSION()")
            .fetch_one(&pool)
            .await
            .map_err(|_| ())?;
        let mut parts = version.split('.');
        let major = parts.next().and_then(|v| v.parse::<u32>().ok()).ok_or(())?;
        let minor = parts.next().and_then(|v| v.parse::<u32>().ok()).ok_or(())?;
        let legacy = version.to_ascii_lowercase().contains("mariadb") || (major, minor) < (5, 7);
        let sql = password_statement(&user, &host, &password, legacy).map_err(|_| ())?;
        (&pool)
            .execute(sql.as_str())
            .await
            .map(|_| ())
            .map_err(|_| ())
    })
    .await;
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
    let (current_user, current_host) = current
        .rsplit_once('@')
        .ok_or("Cannot verify authenticated account.")?;
    if current_user == user && current_host.eq_ignore_ascii_case(host) {
        return Err("Cannot rename or delete the authenticated account.".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn database_modify_account(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
    new_user: Option<String>,
    confirmed: bool,
) -> Result<(), String> {
    if window.label() != "main" || !confirmed {
        return Err("Account modification requires confirmation in the main window.".into());
    }
    let source = account_literal(&user, &host)?;
    let sql = match new_user {
        Some(ref name) => {
            if name == &user {
                return Err("Choose a different username.".into());
            }
            format!(
                "RENAME USER {} TO {}",
                source,
                account_literal(name, &host)?
            )
        }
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
    #[test]
    fn account_modification_guards() {
        assert!(protect_current("root@LOCALHOST", "root", "localhost").is_err());
        assert!(protect_current("root@localhost", "demo", "localhost").is_ok());
        assert!(protect_current("invalid", "demo", "localhost").is_err());
        assert!(account_literal("bad\'", "localhost").is_err());
        assert_eq!(account_literal("demo", "%").unwrap(), "'demo'@'%'");
    }
    #[test]
    fn password_sql() {
        assert_eq!(
            password_statement("demo", "localhost", "LongPassword!42", true).unwrap(),
            "SET PASSWORD FOR 'demo'@'localhost' = PASSWORD('LongPassword!42')"
        );
        assert_eq!(
            password_statement("demo", "localhost", "LongPassword!42", false).unwrap(),
            "ALTER USER 'demo'@'localhost' IDENTIFIED BY 'LongPassword!42'"
        );
        assert!(password_statement("demo", "x'", "LongPassword!42", false).is_err());
    }
    #[test]
    fn valid_account() {
        assert_eq!(
            statement("demo", "localhost", "LongPassword!42").unwrap(),
            "CREATE USER 'demo'@'localhost' IDENTIFIED BY 'LongPassword!42'"
        );
    }
    #[test]
    fn rejects_injection() {
        for (u, h, p) in [
            ("x'", "localhost", "LongPassword!42"),
            ("demo", "x';--", "LongPassword!42"),
            ("demo", "localhost", "LongPassword'42"),
            ("demo", "localhost", "LongPassword\\42"),
        ] {
            assert!(statement(u, h, p).is_err());
        }
    }
    #[test]
    fn rejects_short_password() {
        assert!(statement("demo", "localhost", "short").is_err());
    }
}

// Read only direct, visible privilege metadata; never retrieve authentication hashes.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountPrivilege {
    scope: String,
    schema: Option<String>,
    table: Option<String>,
    column: Option<String>,
    privilege: String,
    grantable: String,
}

#[tauri::command]
pub async fn database_account_privileges(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
) -> Result<Vec<AccountPrivilege>, String> {
    if window.label() != "main" {
        return Err("Privilege inspection is unavailable in this window.".into());
    }
    let grantee = account_literal(&user, &host)?;
    let pool = pool::get(&connection_id).await?;
    let sql = "SELECT 'Global', NULL, NULL, NULL, PRIVILEGE_TYPE, IS_GRANTABLE FROM information_schema.USER_PRIVILEGES WHERE GRANTEE = ? \
        UNION ALL SELECT 'Database', TABLE_SCHEMA, NULL, NULL, PRIVILEGE_TYPE, IS_GRANTABLE FROM information_schema.SCHEMA_PRIVILEGES WHERE GRANTEE = ? \
        UNION ALL SELECT 'Table', TABLE_SCHEMA, TABLE_NAME, NULL, PRIVILEGE_TYPE, IS_GRANTABLE FROM information_schema.TABLE_PRIVILEGES WHERE GRANTEE = ? \
        UNION ALL SELECT 'Column', TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, PRIVILEGE_TYPE, IS_GRANTABLE FROM information_schema.COLUMN_PRIVILEGES WHERE GRANTEE = ? \
        ORDER BY 1, 2, 3, 4, 5 LIMIT 10001";
    type PrivilegeRow = (
        String,
        Option<String>,
        Option<String>,
        Option<String>,
        String,
        String,
    );
    let rows = tokio::time::timeout(
        Duration::from_secs(15),
        sqlx::query_as::<_, PrivilegeRow>(sql)
            .bind(&grantee)
            .bind(&grantee)
            .bind(&grantee)
            .bind(&grantee)
            .fetch_all(&pool),
    )
    .await
    .map_err(|_| "Privilege inspection timed out.".to_string())?
    .map_err(|_| {
        "Unable to read privilege metadata. Check server compatibility and permissions.".to_string()
    })?;
    if rows.len() > 10000 {
        return Err("Privilege inventory exceeds 10,000 entries; inspection is incomplete.".into());
    }
    Ok(rows
        .into_iter()
        .map(
            |(scope, schema, table, column, privilege, grantable)| AccountPrivilege {
                scope,
                schema,
                table,
                column,
                privilege,
                grantable,
            },
        )
        .collect())
}

// Only static, cross-version global privileges are editable in this phase.
const GLOBAL_EDITABLE: &[&str] = &[
    "SELECT",
    "INSERT",
    "UPDATE",
    "DELETE",
    "CREATE",
    "DROP",
    "ALTER",
    "INDEX",
    "CREATE VIEW",
    "SHOW VIEW",
    "TRIGGER",
    "EXECUTE",
    "CREATE ROUTINE",
    "ALTER ROUTINE",
    "CREATE TEMPORARY TABLES",
    "LOCK TABLES",
    "REFERENCES",
    "EVENT",
];

fn global_statement(account: &str, privilege: &str, grant: bool) -> Result<String, String> {
    if !GLOBAL_EDITABLE.contains(&privilege) {
        return Err("Unsupported global privilege.".into());
    }
    Ok(if grant {
        format!("GRANT {} ON *.* TO {}", privilege, account)
    } else {
        format!("REVOKE {} ON *.* FROM {}", privilege, account)
    })
}

#[tauri::command]
pub async fn database_change_global_privilege(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
    privilege: String,
    grant: bool,
    confirmed: bool,
) -> Result<(), String> {
    if window.label() != "main" || !confirmed {
        return Err("Explicit confirmation is required.".into());
    }
    let account = account_literal(&user, &host)?;
    let sql = global_statement(&account, &privilege, grant)?;
    let pool = pool::get(&connection_id).await?;
    tokio::time::timeout(Duration::from_secs(30), async {
        let mut conn = pool.acquire().await.map_err(|_| "Cannot acquire database connection.".to_string())?;
        let current: String = sqlx::query_scalar("SELECT CURRENT_USER()").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify authenticated account.".to_string())?;
        protect_current(&current, &user, &host).map_err(|_| "Cannot edit the authenticated account's privileges.".to_string())?;
        // Require account visibility and existence before GRANT (legacy servers can implicitly create accounts).
        let exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM mysql.user WHERE BINARY User = BINARY ? AND LOWER(Host) = LOWER(?)").bind(&user).bind(&host).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify target account; access to mysql.user is required.".to_string())?;
        if exists != 1 { return Err("Target account no longer exists or is ambiguous.".into()); }
        if grant {
            let (version, mode): (String, String) = sqlx::query_as("SELECT VERSION(), @@SESSION.sql_mode").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify server grant safety.".to_string())?;
            let modern_mysql = !version.to_ascii_lowercase().contains("mariadb") && version.split('.').next().and_then(|v| v.parse::<u32>().ok()).is_some_and(|v| v >= 8);
            if !modern_mysql && !mode.split(',').any(|v| v.eq_ignore_ascii_case("NO_AUTO_CREATE_USER")) { return Err("Legacy GRANT requires NO_AUTO_CREATE_USER in the session SQL mode. Ask your DBA to configure it before reconnecting.".into()); }
        }
        (&mut *conn).execute(sql.as_str()).await.map(|_| ()).map_err(|_| "Privilege change not confirmed. Check server permissions and refresh before retrying.".to_string())
    }).await.map_err(|_| "Privilege change timed out; outcome unknown. Refresh before retrying.".to_string())?
}

#[cfg(test)]
mod global_privilege_tests {
    use super::*;
    #[test]
    fn allowlist_and_sql() {
        let account = account_literal("demo", "localhost").unwrap();
        assert_eq!(
            global_statement(&account, "SELECT", true).unwrap(),
            "GRANT SELECT ON *.* TO 'demo'@'localhost'"
        );
        assert_eq!(
            global_statement(&account, "SELECT", false).unwrap(),
            "REVOKE SELECT ON *.* FROM 'demo'@'localhost'"
        );
        for value in ["ALL", "GRANT OPTION", "SUPER", "SELECT; DROP USER x"] {
            assert!(global_statement(&account, value, true).is_err());
        }
    }
}

fn schema_statement(
    account: &str,
    schema: &str,
    privilege: &str,
    grant: bool,
) -> Result<String, String> {
    // Restrict names until wildcard escaping and partial-revoke modes are tested.
    if schema.is_empty()
        || schema.len() > 64
        || !schema
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-')
    {
        return Err(
            "Use a database name containing only ASCII letters, digits or hyphens in this version."
                .into(),
        );
    }
    if ["mysql", "information_schema", "performance_schema", "sys"]
        .iter()
        .any(|v| schema.eq_ignore_ascii_case(v))
    {
        return Err("System database privilege editing is disabled.".into());
    }
    if !GLOBAL_EDITABLE.contains(&privilege) {
        return Err("Unsupported database privilege.".into());
    }
    Ok(if grant {
        format!("GRANT {} ON `{}`.* TO {}", privilege, schema, account)
    } else {
        format!("REVOKE {} ON `{}`.* FROM {}", privilege, schema, account)
    })
}
#[tauri::command]
pub async fn database_change_schema_privilege(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
    schema: String,
    privilege: String,
    grant: bool,
    confirmed: bool,
) -> Result<(), String> {
    if window.label() != "main" || !confirmed {
        return Err("Explicit confirmation is required.".into());
    }
    let account = account_literal(&user, &host)?;
    let sql = schema_statement(&account, &schema, &privilege, grant)?;
    let pool = pool::get(&connection_id).await?;
    tokio::time::timeout(Duration::from_secs(30), async {
        let mut conn = pool.acquire().await.map_err(|_| "Cannot acquire database connection.".to_string())?;
        let current: String = sqlx::query_scalar("SELECT CURRENT_USER()").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify authenticated account.".to_string())?;
        protect_current(&current, &user, &host).map_err(|_| "Cannot edit the authenticated account's privileges.".to_string())?;
        // Require account visibility and existence before GRANT (legacy servers can implicitly create accounts).
        let exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM mysql.user WHERE BINARY User = BINARY ? AND LOWER(Host) = LOWER(?)").bind(&user).bind(&host).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify target account; access to mysql.user is required.".to_string())?;
        if exists != 1 { return Err("Target account no longer exists or is ambiguous.".into()); }
        let schema_exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE BINARY SCHEMA_NAME = BINARY ?").bind(&schema).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify database visibility.".to_string())?;
        if schema_exists != 1 { return Err("Database does not exist or is not visible.".into()); }
        if grant {
            let (version, mode): (String, String) = sqlx::query_as("SELECT VERSION(), @@SESSION.sql_mode").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify server grant safety.".to_string())?;
            let modern_mysql = !version.to_ascii_lowercase().contains("mariadb") && version.split('.').next().and_then(|v| v.parse::<u32>().ok()).is_some_and(|v| v >= 8);
            if !modern_mysql && !mode.split(',').any(|v| v.eq_ignore_ascii_case("NO_AUTO_CREATE_USER")) { return Err("Legacy GRANT requires NO_AUTO_CREATE_USER in the session SQL mode. Ask your DBA to configure it before reconnecting.".into()); }
        }
        (&mut *conn).execute(sql.as_str()).await.map(|_| ()).map_err(|_| "Privilege change not confirmed. Check server permissions and refresh before retrying.".to_string())
    }).await.map_err(|_| "Privilege change timed out; outcome unknown. Refresh before retrying.".to_string())?
}

#[cfg(test)]
mod schema_privilege_tests {
    use super::*;
    #[test]
    fn scope_validation() {
        assert_eq!(
            schema_statement("'demo'@'localhost'", "inventory", "SELECT", true).unwrap(),
            "GRANT SELECT ON `inventory`.* TO 'demo'@'localhost'"
        );
        for name in ["a_b", "a%b", "mysql", "a`b", ""] {
            assert!(schema_statement("'demo'@'localhost'", name, "SELECT", true).is_err());
        }
    }
}

fn table_statement(
    account: &str,
    schema: &str,
    table: &str,
    privilege: &str,
    grant: bool,
) -> Result<String, String> {
    // Restrict names until wildcard escaping and partial-revoke modes are tested.
    if schema.is_empty()
        || schema.len() > 64
        || !schema
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Use a database name containing only ASCII letters, digits, underscores or hyphens in this version.".into());
    }
    if ["mysql", "information_schema", "performance_schema", "sys"]
        .iter()
        .any(|v| schema.eq_ignore_ascii_case(v))
    {
        return Err("System database privilege editing is disabled.".into());
    }
    if table.is_empty()
        || table.len() > 64
        || !table
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Unsupported table name.".into());
    }
    if ![
        "SELECT",
        "INSERT",
        "UPDATE",
        "DELETE",
        "CREATE",
        "DROP",
        "ALTER",
        "INDEX",
        "REFERENCES",
        "CREATE VIEW",
        "SHOW VIEW",
        "TRIGGER",
    ]
    .contains(&privilege)
    {
        return Err("Unsupported table privilege.".into());
    }
    Ok(if grant {
        format!(
            "GRANT {} ON `{}`.`{}` TO {}",
            privilege, schema, table, account
        )
    } else {
        format!(
            "REVOKE {} ON `{}`.`{}` FROM {}",
            privilege, schema, table, account
        )
    })
}
#[tauri::command]
pub async fn database_change_table_privilege(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
    schema: String,
    table: String,
    privilege: String,
    grant: bool,
    confirmed: bool,
) -> Result<(), String> {
    if window.label() != "main" || !confirmed {
        return Err("Explicit confirmation is required.".into());
    }
    let account = account_literal(&user, &host)?;
    let sql = table_statement(&account, &schema, &table, &privilege, grant)?;
    let pool = pool::get(&connection_id).await?;
    tokio::time::timeout(Duration::from_secs(30), async {
        let mut conn = pool.acquire().await.map_err(|_| "Cannot acquire database connection.".to_string())?;
        let current: String = sqlx::query_scalar("SELECT CURRENT_USER()").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify authenticated account.".to_string())?;
        protect_current(&current, &user, &host).map_err(|_| "Cannot edit the authenticated account's privileges.".to_string())?;
        // Require account visibility and existence before GRANT (legacy servers can implicitly create accounts).
        let exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM mysql.user WHERE BINARY User = BINARY ? AND LOWER(Host) = LOWER(?)").bind(&user).bind(&host).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify target account; access to mysql.user is required.".to_string())?;
        if exists != 1 { return Err("Target account no longer exists or is ambiguous.".into()); }
        let schema_exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE BINARY SCHEMA_NAME = BINARY ?").bind(&schema).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify database visibility.".to_string())?;
        if schema_exists != 1 { return Err("Database does not exist or is not visible.".into()); }
        let table_exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA = BINARY ? AND BINARY TABLE_NAME = BINARY ?").bind(&schema).bind(&table).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify table visibility.".to_string())?;
        if table_exists != 1 { return Err("Table does not exist or is not visible.".into()); }
        if grant {
            let (version, mode): (String, String) = sqlx::query_as("SELECT VERSION(), @@SESSION.sql_mode").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify server grant safety.".to_string())?;
            let modern_mysql = !version.to_ascii_lowercase().contains("mariadb") && version.split('.').next().and_then(|v| v.parse::<u32>().ok()).is_some_and(|v| v >= 8);
            if !modern_mysql && !mode.split(',').any(|v| v.eq_ignore_ascii_case("NO_AUTO_CREATE_USER")) { return Err("Legacy GRANT requires NO_AUTO_CREATE_USER in the session SQL mode. Ask your DBA to configure it before reconnecting.".into()); }
        }
        (&mut *conn).execute(sql.as_str()).await.map(|_| ()).map_err(|_| "Privilege change not confirmed. Check server permissions and refresh before retrying.".to_string())
    }).await.map_err(|_| "Privilege change timed out; outcome unknown. Refresh before retrying.".to_string())?
}

#[cfg(test)]
mod table_privilege_tests {
    use super::*;
    #[test]
    fn exact_scope() {
        assert_eq!(
            table_statement("'demo'@'localhost'", "my_db", "my_table", "SELECT", true).unwrap(),
            "GRANT SELECT ON `my_db`.`my_table` TO 'demo'@'localhost'"
        );
        assert_eq!(
            table_statement("'demo'@'localhost'", "my_db", "my_table", "SELECT", false).unwrap(),
            "REVOKE SELECT ON `my_db`.`my_table` FROM 'demo'@'localhost'"
        );
        for name in ["*", "a%b", "a`b", ""] {
            assert!(table_statement("'demo'@'localhost'", "my_db", name, "SELECT", true).is_err());
        }
        assert!(table_statement("'demo'@'localhost'", "mysql", "user", "SELECT", true).is_err());
        assert!(table_statement("'demo'@'localhost'", "my_db", "my_table", "SUPER", true).is_err());
    }
}

fn column_statement(
    account: &str,
    schema: &str,
    table: &str,
    column: &str,
    privilege: &str,
    grant: bool,
) -> Result<String, String> {
    // Restrict names until wildcard escaping and partial-revoke modes are tested.
    if schema.is_empty()
        || schema.len() > 64
        || !schema
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Use a database name containing only ASCII letters, digits, underscores or hyphens in this version.".into());
    }
    if ["mysql", "information_schema", "performance_schema", "sys"]
        .iter()
        .any(|v| schema.eq_ignore_ascii_case(v))
    {
        return Err("System database privilege editing is disabled.".into());
    }
    if table.is_empty()
        || table.len() > 64
        || !table
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Unsupported table name.".into());
    }
    if column.is_empty()
        || column.len() > 64
        || !column
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Unsupported column name.".into());
    }
    if !["SELECT", "INSERT", "UPDATE", "REFERENCES"].contains(&privilege) {
        return Err("Unsupported column privilege.".into());
    }
    Ok(if grant {
        format!(
            "GRANT {} (`{}`) ON `{}`.`{}` TO {}",
            privilege, column, schema, table, account
        )
    } else {
        format!(
            "REVOKE {} (`{}`) ON `{}`.`{}` FROM {}",
            privilege, column, schema, table, account
        )
    })
}
#[tauri::command]
pub async fn database_change_column_privilege(
    window: tauri::WebviewWindow,
    connection_id: String,
    user: String,
    host: String,
    schema: String,
    table: String,
    column: String,
    privilege: String,
    grant: bool,
    confirmed: bool,
) -> Result<(), String> {
    if window.label() != "main" || !confirmed {
        return Err("Explicit confirmation is required.".into());
    }
    let account = account_literal(&user, &host)?;
    let sql = column_statement(&account, &schema, &table, &column, &privilege, grant)?;
    let pool = pool::get(&connection_id).await?;
    tokio::time::timeout(Duration::from_secs(30), async {
        let mut conn = pool.acquire().await.map_err(|_| "Cannot acquire database connection.".to_string())?;
        let current: String = sqlx::query_scalar("SELECT CURRENT_USER()").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify authenticated account.".to_string())?;
        protect_current(&current, &user, &host).map_err(|_| "Cannot edit the authenticated account's privileges.".to_string())?;
        // Require account visibility and existence before GRANT (legacy servers can implicitly create accounts).
        let exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM mysql.user WHERE BINARY User = BINARY ? AND LOWER(Host) = LOWER(?)").bind(&user).bind(&host).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify target account; access to mysql.user is required.".to_string())?;
        if exists != 1 { return Err("Target account no longer exists or is ambiguous.".into()); }
        let schema_exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE BINARY SCHEMA_NAME = BINARY ?").bind(&schema).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify database visibility.".to_string())?;
        if schema_exists != 1 { return Err("Database does not exist or is not visible.".into()); }
        let table_exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA = BINARY ? AND BINARY TABLE_NAME = BINARY ?").bind(&schema).bind(&table).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify table visibility.".to_string())?;
        if table_exists != 1 { return Err("Table does not exist or is not visible.".into()); }
        let column_exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE BINARY TABLE_SCHEMA = BINARY ? AND BINARY TABLE_NAME = BINARY ? AND BINARY COLUMN_NAME = BINARY ?").bind(&schema).bind(&table).bind(&column).fetch_one(&mut *conn).await.map_err(|_| "Cannot verify column visibility.".to_string())?;
        if column_exists != 1 { return Err("Column does not exist or is not visible.".into()); }
        if grant {
            let (version, mode): (String, String) = sqlx::query_as("SELECT VERSION(), @@SESSION.sql_mode").fetch_one(&mut *conn).await.map_err(|_| "Cannot verify server grant safety.".to_string())?;
            let modern_mysql = !version.to_ascii_lowercase().contains("mariadb") && version.split('.').next().and_then(|v| v.parse::<u32>().ok()).is_some_and(|v| v >= 8);
            if !modern_mysql && !mode.split(',').any(|v| v.eq_ignore_ascii_case("NO_AUTO_CREATE_USER")) { return Err("Legacy GRANT requires NO_AUTO_CREATE_USER in the session SQL mode. Ask your DBA to configure it before reconnecting.".into()); }
        }
        (&mut *conn).execute(sql.as_str()).await.map(|_| ()).map_err(|_| "Privilege change not confirmed. Check server permissions and refresh before retrying.".to_string())
    }).await.map_err(|_| "Privilege change timed out; outcome unknown. Refresh before retrying.".to_string())?
}

#[cfg(test)]
mod column_privilege_tests {
    use super::*;
    #[test]
    fn exact_column_scope() {
        let a = "'demo'@'localhost'";
        assert_eq!(
            column_statement(a, "my_db", "users", "email", "SELECT", true).unwrap(),
            "GRANT SELECT (`email`) ON `my_db`.`users` TO 'demo'@'localhost'"
        );
        assert_eq!(
            column_statement(a, "my_db", "users", "email", "UPDATE", false).unwrap(),
            "REVOKE UPDATE (`email`) ON `my_db`.`users` FROM 'demo'@'localhost'"
        );
        for name in ["*", "a%b", "a`b", "", "a,b"] {
            assert!(column_statement(a, "my_db", "users", name, "SELECT", true).is_err());
        }
        assert!(column_statement(a, "mysql", "user", "Host", "SELECT", true).is_err());
        assert!(column_statement(a, "my_db", "users", "email", "DELETE", true).is_err());
    }
}
