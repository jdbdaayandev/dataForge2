use super::pool;
use serde::Serialize;
use std::time::Duration;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SchemaMetadata {
    pub name: String,
    pub system: bool,
}

fn is_system_schema(name: &str) -> bool {
    matches!(
        name,
        "information_schema" | "performance_schema" | "mysql" | "sys"
    )
}

fn schema_metadata(name: String) -> SchemaMetadata {
    let system = is_system_schema(&name);
    SchemaMetadata { name, system }
}

/// Return schemas visible to the authenticated account without changing its session.
pub async fn list_schemas(connection_id: &str) -> Result<Vec<SchemaMetadata>, String> {
    let pool = pool::get(connection_id).await?;
    let names = tokio::time::timeout(Duration::from_secs(15), async {
        sqlx::query_scalar::<_, String>("SHOW DATABASES")
            .fetch_all(&pool)
            .await
    })
    .await
    .map_err(|_| "Database metadata request timed out.".to_string())?
    .map_err(|_| {
        "Unable to list databases. Check connection status and permissions.".to_string()
    })?;
    Ok(names.into_iter().map(schema_metadata).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identifies_system_schemas() {
        for name in ["mysql", "sys", "information_schema", "performance_schema"] {
            assert!(schema_metadata(name.into()).system);
        }
    }

    #[test]
    fn preserves_user_schema_names() {
        let schema = schema_metadata("My Database".into());
        assert_eq!(schema.name, "My Database");
        assert!(!schema.system);
        assert!(!is_system_schema("test"));
        assert!(!is_system_schema("MYSQL"));
    }
}

/// List visible base tables without changing the pooled session database.
pub async fn list_tables(connection_id: &str, schema: &str) -> Result<Vec<String>, String> {
    let pool = pool::get(connection_id).await?;
    tokio::time::timeout(Duration::from_secs(15),
        sqlx::query_scalar::<_, String>(
            "SELECT TABLE_NAME FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA = BINARY ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME"
        ).bind(schema).fetch_all(&pool)
    ).await.map_err(|_| "Table metadata request timed out.".to_string())?
     .map_err(|_| "Unable to list tables. Check connection status and permissions.".to_string())
}

/// List visible views without changing the pooled session database.
pub async fn list_views(connection_id: &str, schema: &str) -> Result<Vec<String>, String> {
    let pool = pool::get(connection_id).await?;
    tokio::time::timeout(Duration::from_secs(15),
        sqlx::query_scalar::<_, String>(
            "SELECT TABLE_NAME FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA = BINARY ? AND TABLE_TYPE = 'VIEW' ORDER BY TABLE_NAME"
        ).bind(schema).fetch_all(&pool)
    ).await.map_err(|_| "View metadata request timed out.".to_string())?
     .map_err(|_| "Unable to list views. Check connection status and permissions.".to_string())
}

/// List routines visible to the current account without changing the session schema.
async fn list_routines(
    connection_id: &str,
    schema: &str,
    routine_type: &str,
) -> Result<Vec<String>, String> {
    let pool = pool::get(connection_id).await?;
    tokio::time::timeout(Duration::from_secs(15),
        sqlx::query_scalar::<_, String>(
            "SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE BINARY ROUTINE_SCHEMA = BINARY ? AND ROUTINE_TYPE = ? ORDER BY ROUTINE_NAME"
        ).bind(schema).bind(routine_type).fetch_all(&pool)
    ).await.map_err(|_| "Routine metadata request timed out.".to_string())?
     .map_err(|_| "Unable to list routines. Check connection status and permissions.".to_string())
}

pub async fn list_procedures(connection_id: &str, schema: &str) -> Result<Vec<String>, String> {
    list_routines(connection_id, schema, "PROCEDURE").await
}

pub async fn list_functions(connection_id: &str, schema: &str) -> Result<Vec<String>, String> {
    list_routines(connection_id, schema, "FUNCTION").await
}

/// List visible triggers for the selected schema.
pub async fn list_triggers(connection_id: &str, schema: &str) -> Result<Vec<String>, String> {
    let pool = pool::get(connection_id).await?;
    tokio::time::timeout(Duration::from_secs(15),
        sqlx::query_scalar::<_, String>("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE BINARY TRIGGER_SCHEMA = BINARY ? ORDER BY TRIGGER_NAME")
            .bind(schema).fetch_all(&pool)
    ).await.map_err(|_| "Trigger metadata request timed out.".to_string())?
     .map_err(|_| "Unable to list triggers. Check connection status and permissions.".to_string())
}

/// List visible events for the selected schema.
pub async fn list_events(connection_id: &str, schema: &str) -> Result<Vec<String>, String> {
    let pool = pool::get(connection_id).await?;
    tokio::time::timeout(Duration::from_secs(15),
        sqlx::query_scalar::<_, String>("SELECT EVENT_NAME FROM information_schema.EVENTS WHERE BINARY EVENT_SCHEMA = BINARY ? ORDER BY EVENT_NAME")
            .bind(schema).fetch_all(&pool)
    ).await.map_err(|_| "Event metadata request timed out.".to_string())?
     .map_err(|_| "Unable to list events. Check connection status and permissions.".to_string())
}
