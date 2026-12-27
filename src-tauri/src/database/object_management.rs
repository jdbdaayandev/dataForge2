use serde::{Deserialize, Serialize};
use sqlx::{Executor, Row};
use std::time::Duration;

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ObjectKind {
    Procedure,
    Function,
    Trigger,
    Event,
    View,
}

impl ObjectKind {
    fn keyword(self) -> &'static str {
        match self {
            Self::Procedure => "PROCEDURE",
            Self::Function => "FUNCTION",
            Self::Trigger => "TRIGGER",
            Self::Event => "EVENT",
            Self::View => "VIEW",
        }
    }
    fn definition_field(self) -> &'static str {
        match self {
            Self::Procedure => "Create Procedure",
            Self::Function => "Create Function",
            Self::Trigger => "SQL Original Statement",
            Self::Event => "Create Event",
            Self::View => "Create View",
        }
    }
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectRequest {
    connection_id: String,
    database: String,
    name: String,
    kind: ObjectKind,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectDefinition {
    database: String,
    name: String,
    kind: ObjectKind,
    ddl: String,
    sql_mode: Option<String>,
    character_set_client: Option<String>,
    collation_connection: Option<String>,
}
fn quote(value: &str) -> Result<String, String> {
    if value.trim().is_empty() || value.chars().count() > 64 || value.chars().any(char::is_control)
    {
        return Err("Invalid object identifier".into());
    }
    Ok(format!("`{}`", value.replace('`', "``")))
}
#[tauri::command]
pub async fn database_object_definition(input: ObjectRequest) -> Result<ObjectDefinition, String> {
    let sql = format!(
        "SHOW CREATE {} {}.{}",
        input.kind.keyword(),
        quote(&input.database)?,
        quote(&input.name)?
    );
    let pool = super::pool::get(&input.connection_id).await?;
    let row = tokio::time::timeout(Duration::from_secs(30), sqlx::query(&sql).fetch_one(&pool))
        .await
        .map_err(|_| "Object definition request timed out".to_string())?
        .map_err(|e| format!("Unable to read object definition: {e}"))?;
    let ddl: Option<String> = row
        .try_get_unchecked(input.kind.definition_field())
        .map_err(|e| format!("Unable to decode object definition: {e}"))?;
    let ddl = ddl
        .filter(|v| !v.is_empty())
        .ok_or_else(|| "Object definition is not visible to this account".to_string())?;
    if ddl.len() > 4 * 1024 * 1024 {
        return Err("Object definition exceeds 4 MiB".into());
    }
    Ok(ObjectDefinition {
        database: input.database,
        name: input.name,
        kind: input.kind,
        ddl,
        sql_mode: row
            .try_get_unchecked::<Option<String>, _>("sql_mode")
            .ok()
            .flatten(),
        character_set_client: row
            .try_get_unchecked::<Option<String>, _>("character_set_client")
            .ok()
            .flatten(),
        collation_connection: row
            .try_get_unchecked::<Option<String>, _>("collation_connection")
            .ok()
            .flatten(),
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn escapes_identifiers() {
        assert_eq!(quote("a`b").unwrap(), "`a``b`");
    }
    #[test]
    fn rejects_invalid_identifiers() {
        for v in ["", " ", "a\0b", "a\nb"] {
            assert!(quote(v).is_err());
        }
        assert!(quote(&"a".repeat(65)).is_err());
    }
    #[test]
    fn fixed_keywords() {
        assert_eq!(ObjectKind::Trigger.keyword(), "TRIGGER");
        assert_eq!(ObjectKind::Procedure.definition_field(), "Create Procedure");
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcedureChange {
    connection_id: String,
    database: String,
    name: String,
    action: String,
    comment: String,
    expected_ddl: Option<String>,
    preview: String,
}
fn procedure_sql(input: &ProcedureChange) -> Result<String, String> {
    if ["mysql", "sys", "information_schema", "performance_schema"]
        .iter()
        .any(|v| input.database.eq_ignore_ascii_case(v))
    {
        return Err("System database is protected".into());
    }
    let name = format!("{}.{}", quote(&input.database)?, quote(&input.name)?);
    if input.comment.len() > 64
        || input
            .comment
            .chars()
            .any(|c| c.is_control() || c == '\\' || c == '\'')
    {
        return Err(
            "Comment must be at most 64 bytes without quotes, backslashes or control characters"
                .into(),
        );
    }
    match input.action.as_str() {
        "create" => Ok(format!(
            "CREATE PROCEDURE {name}() COMMENT '{}' SELECT 1",
            input.comment
        )),
        "alter" => Ok(format!(
            "ALTER PROCEDURE {name} COMMENT '{}'",
            input.comment
        )),
        "drop" => Ok(format!("DROP PROCEDURE {name}")),
        _ => Err("Unsupported procedure action".into()),
    }
}
#[tauri::command]
pub async fn database_procedure_change(input: ProcedureChange) -> Result<(), String> {
    let sql = procedure_sql(&input)?;
    if sql != input.preview {
        return Err("SQL preview changed".into());
    }
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    conn.close_on_drop();
    if input.action != "create" {
        let check = format!(
            "SHOW CREATE PROCEDURE {}.{}",
            quote(&input.database)?,
            quote(&input.name)?
        );
        let row = tokio::time::timeout(
            Duration::from_secs(30),
            sqlx::query(&check).fetch_one(&mut *conn),
        )
        .await
        .map_err(|_| "Definition lookup timed out".to_string())?
        .map_err(|e| e.to_string())?;
        let ddl: Option<String> = row
            .try_get_unchecked("Create Procedure")
            .map_err(|e| e.to_string())?;
        if ddl.is_none() || ddl != input.expected_ddl {
            return Err("Definition changed or unavailable; refresh first".into());
        }
    }
    tokio::time::timeout(Duration::from_secs(60), (&mut *conn).execute(sql.as_str()))
        .await
        .map_err(|_| "DDL timed out; outcome uncertain. Refresh before retrying.".to_string())?
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcedureParameter {
    name: String,
    mode: String,
    data_type: String,
}
async fn parameters(
    pool: &sqlx::MySqlPool,
    database: &str,
    name: &str,
) -> Result<Vec<ProcedureParameter>, String> {
    let rows = sqlx::query("SELECT PARAMETER_NAME, PARAMETER_MODE, DTD_IDENTIFIER FROM information_schema.PARAMETERS WHERE BINARY SPECIFIC_SCHEMA = BINARY ? AND BINARY SPECIFIC_NAME = BINARY ? AND ROUTINE_TYPE = 'PROCEDURE' ORDER BY ORDINAL_POSITION LIMIT 129")
        .bind(database).bind(name).fetch_all(pool).await.map_err(|e| e.to_string())?;
    if rows.len() > 128 {
        return Err("Too many parameters".into());
    }
    rows.into_iter()
        .map(|r| {
            Ok(ProcedureParameter {
                name: r
                    .try_get_unchecked("PARAMETER_NAME")
                    .map_err(|e| e.to_string())?,
                mode: r
                    .try_get_unchecked("PARAMETER_MODE")
                    .map_err(|e| e.to_string())?,
                data_type: r
                    .try_get_unchecked("DTD_IDENTIFIER")
                    .map_err(|e| e.to_string())?,
            })
        })
        .collect()
}
#[tauri::command]
pub async fn database_procedure_parameters(
    input: ObjectRequest,
) -> Result<Vec<ProcedureParameter>, String> {
    quote(&input.database)?;
    quote(&input.name)?;
    let pool = super::pool::get(&input.connection_id).await?;
    tokio::time::timeout(
        Duration::from_secs(30),
        parameters(&pool, &input.database, &input.name),
    )
    .await
    .map_err(|_| "Parameter lookup timed out".to_string())?
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcedureCall {
    connection_id: String,
    database: String,
    name: String,
    expected_ddl: String,
    values: Vec<Option<String>>,
}
#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProcedureResult {
    sets: Vec<ProcedureSet>,
    truncated: bool,
}
#[derive(Serialize, Default)]
pub struct ProcedureSet {
    columns: Vec<String>,
    rows: Vec<Vec<Option<String>>>,
}
#[tauri::command]
pub async fn database_procedure_call(input: ProcedureCall) -> Result<ProcedureResult, String> {
    use futures_util::TryStreamExt;
    use sqlx::{Column, Either, ValueRef};
    if ["mysql", "sys", "information_schema", "performance_schema"]
        .iter()
        .any(|v| input.database.eq_ignore_ascii_case(v))
    {
        return Err("System database is protected".into());
    }
    let target = format!("{}.{}", quote(&input.database)?, quote(&input.name)?);
    let pool = super::pool::get(&input.connection_id).await?;
    let params = tokio::time::timeout(
        Duration::from_secs(30),
        parameters(&pool, &input.database, &input.name),
    )
    .await
    .map_err(|_| "Parameter lookup timed out".to_string())??;
    if params.len() != input.values.len() || params.iter().any(|p| p.mode != "IN") {
        return Err("Only IN parameters are supported in this release".into());
    }
    if input
        .values
        .iter()
        .flatten()
        .map(|v| v.len())
        .sum::<usize>()
        > 65536
    {
        return Err("Input exceeds 64 KiB".into());
    }
    let args: Vec<String> = input
        .values
        .iter()
        .map(|v| match v {
            None => "NULL".into(),
            Some(v) => format!(
                "CONVERT(X'{}' USING utf8mb4)",
                v.as_bytes()
                    .iter()
                    .map(|b| format!("{b:02X}"))
                    .collect::<Vec<_>>()
                    .join("")
            ),
        })
        .collect();
    let sql = format!("CALL {target}({})", args.join(", "));
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    conn.close_on_drop();
    let check = format!("SHOW CREATE PROCEDURE {target}");
    let row = tokio::time::timeout(
        Duration::from_secs(30),
        sqlx::query(&check).fetch_one(&mut *conn),
    )
    .await
    .map_err(|_| "Definition lookup timed out".to_string())?
    .map_err(|e| e.to_string())?;
    let ddl: Option<String> = row
        .try_get_unchecked("Create Procedure")
        .map_err(|e| e.to_string())?;
    if ddl.as_deref() != Some(input.expected_ddl.as_str()) {
        return Err("Procedure changed; refresh first".into());
    }
    let work = async {
        let mut result = ProcedureResult::default();
        let mut current = ProcedureSet::default();
        let mut count = 0usize;
        let mut bytes = 0usize;
        let mut stream = (&mut *conn).fetch_many(sql.as_str());
        while let Some(item) = stream.try_next().await.map_err(|e| e.to_string())? {
            match item {
                Either::Left(_) => {
                    if !current.columns.is_empty() {
                        result.sets.push(std::mem::take(&mut current));
                    }
                }
                Either::Right(row) => {
                    if count >= 1000 || bytes >= 4 * 1024 * 1024 || result.sets.len() >= 20 {
                        result.truncated = true;
                        continue;
                    }
                    if current.columns.is_empty() {
                        current.columns =
                            row.columns().iter().map(|c| c.name().to_owned()).collect();
                    }
                    let mut cells = Vec::new();
                    for i in 0..row.len() {
                        if row.try_get_raw(i).map_err(|e| e.to_string())?.is_null() {
                            cells.push(None);
                            continue;
                        }
                        let data: Vec<u8> = row.try_get_unchecked(i).map_err(|e| e.to_string())?;
                        bytes = bytes.saturating_add(data.len().saturating_mul(2));
                        if bytes > 4 * 1024 * 1024 {
                            break;
                        }
                        cells.push(Some(match String::from_utf8(data) {
                            Ok(s) => s,
                            Err(e) => format!(
                                "0x{}",
                                e.as_bytes()
                                    .iter()
                                    .map(|b| format!("{b:02X}"))
                                    .collect::<Vec<_>>()
                                    .join("")
                            ),
                        }));
                    }
                    if cells.len() == row.len() {
                        current.rows.push(cells);
                        count += 1;
                    } else {
                        result.truncated = true;
                    }
                }
            }
        }
        if !current.columns.is_empty() {
            result.sets.push(current);
        }
        Ok::<_, String>(result)
    };
    tokio::time::timeout(Duration::from_secs(120), work)
        .await
        .map_err(|_| "CALL timed out; outcome uncertain. Do not retry blindly.".to_string())?
        .map_err(|e| format!("CALL failed; changes may already have occurred: {e}"))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManagedChange {
    connection_id: String,
    database: String,
    name: String,
    kind: ObjectKind,
    action: String,
    comment: String,
    table: String,
    timing: String,
    event: String,
    expected_ddl: Option<String>,
    preview: String,
}
fn managed_sql(i: &ManagedChange) -> Result<String, String> {
    if ["mysql", "sys", "information_schema", "performance_schema"]
        .iter()
        .any(|v| i.database.eq_ignore_ascii_case(v))
    {
        return Err("System database is protected".into());
    }
    if !matches!(
        i.kind,
        ObjectKind::Function | ObjectKind::Trigger | ObjectKind::Event | ObjectKind::View
    ) {
        return Err("Unsupported object kind".into());
    }
    let target = format!("{}.{}", quote(&i.database)?, quote(&i.name)?);
    if i.comment.len() > 64
        || i.comment
            .chars()
            .any(|c| c.is_control() || c == '\\' || c == '\'')
    {
        return Err("Invalid comment".into());
    }
    match (i.kind, i.action.as_str()) {
        (ObjectKind::Function, "create") => Ok(format!(
            "CREATE FUNCTION {target}() RETURNS INT DETERMINISTIC NO SQL COMMENT '{}' RETURN 1",
            i.comment
        )),
        (ObjectKind::Function, "alter") => {
            Ok(format!("ALTER FUNCTION {target} COMMENT '{}'", i.comment))
        }
        (ObjectKind::Trigger, "create") => {
            if !matches!(i.timing.as_str(), "BEFORE" | "AFTER")
                || !matches!(i.event.as_str(), "INSERT" | "UPDATE" | "DELETE")
            {
                return Err("Invalid trigger timing or event".into());
            }
            Ok(format!(
                "CREATE TRIGGER {target} {} {} ON {}.{} FOR EACH ROW BEGIN DECLARE hexora_placeholder INT DEFAULT 0; END",
                i.timing,
                i.event,
                quote(&i.database)?,
                quote(&i.table)?
            ))
        }
        (ObjectKind::Event, "create") => Ok(format!(
            "CREATE EVENT {target} ON SCHEDULE EVERY 1 DAY DISABLE DO SELECT 1"
        )),
        (ObjectKind::Event, "enable") => Ok(format!("ALTER EVENT {target} ENABLE")),
        (ObjectKind::Event, "disable") => Ok(format!("ALTER EVENT {target} DISABLE")),
        (ObjectKind::View, "create") => Ok(format!(
            "CREATE SQL SECURITY INVOKER VIEW {target} AS SELECT 1 AS value"
        )),
        (_, "drop") => Ok(format!("DROP {} {target}", i.kind.keyword())),
        _ => Err("Unsupported action".into()),
    }
}
#[tauri::command]
pub async fn database_managed_object_change(input: ManagedChange) -> Result<(), String> {
    let sql = managed_sql(&input)?;
    if sql != input.preview {
        return Err("SQL preview changed".into());
    }
    let pool = super::pool::get(&input.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    conn.close_on_drop();
    if input.action != "create" {
        let check = format!(
            "SHOW CREATE {} {}.{}",
            input.kind.keyword(),
            quote(&input.database)?,
            quote(&input.name)?
        );
        let row = tokio::time::timeout(
            Duration::from_secs(30),
            sqlx::query(&check).fetch_one(&mut *conn),
        )
        .await
        .map_err(|_| "Definition lookup timed out".to_string())?
        .map_err(|e| e.to_string())?;
        let ddl: Option<String> = row
            .try_get_unchecked(input.kind.definition_field())
            .map_err(|e| e.to_string())?;
        if ddl.is_none() || ddl != input.expected_ddl {
            return Err("Definition changed or unavailable; refresh first".into());
        }
    }
    tokio::time::timeout(Duration::from_secs(60), (&mut *conn).execute(sql.as_str()))
        .await
        .map_err(|_| "DDL timed out; outcome uncertain. Refresh before retrying.".to_string())?
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Dependency {
    database: String,
    name: String,
    kind: String,
    relation: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DependencyReport {
    rows: Vec<Dependency>,
    warnings: Vec<String>,
}
#[tauri::command]
pub async fn database_object_dependencies(
    input: ObjectRequest,
) -> Result<DependencyReport, String> {
    quote(&input.database)?;
    quote(&input.name)?;
    let pool = super::pool::get(&input.connection_id).await?;
    let mut report=DependencyReport { rows:vec![], warnings:vec!["Only visible metadata is inspected. Routine bodies, dynamic SQL and indirect dependencies are not resolved. An empty report does not establish that deletion is safe.".into()] };
    let mut queries: Vec<(&str, &str, &str)> = vec![];
    match input.kind {
        ObjectKind::Trigger => queries.push(("SELECT EVENT_OBJECT_SCHEMA AS db, EVENT_OBJECT_TABLE AS obj FROM information_schema.TRIGGERS WHERE BINARY TRIGGER_SCHEMA=BINARY ? AND BINARY TRIGGER_NAME=BINARY ? LIMIT 501","table","Trigger fires on")),
        ObjectKind::View => {
            queries.push(("SELECT TABLE_SCHEMA AS db,TABLE_NAME AS obj FROM information_schema.VIEW_TABLE_USAGE WHERE BINARY VIEW_SCHEMA=BINARY ? AND BINARY VIEW_NAME=BINARY ? LIMIT 501","table/view","References"));
            queries.push(("SELECT VIEW_SCHEMA AS db,VIEW_NAME AS obj FROM information_schema.VIEW_TABLE_USAGE WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? LIMIT 501","view","Referenced by"));
            queries.push(("SELECT SPECIFIC_SCHEMA AS db,SPECIFIC_NAME AS obj FROM information_schema.VIEW_ROUTINE_USAGE WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? LIMIT 501","function","References"));
        },
        ObjectKind::Function => queries.push(("SELECT TABLE_SCHEMA AS db,TABLE_NAME AS obj FROM information_schema.VIEW_ROUTINE_USAGE WHERE BINARY SPECIFIC_SCHEMA=BINARY ? AND BINARY SPECIFIC_NAME=BINARY ? LIMIT 501","view","Referenced by")),
        _ => report.warnings.push("No reliable direct dependency metadata is available for this object type.".into()),
    }
    for (sql, kind, relation) in queries {
        match tokio::time::timeout(Duration::from_secs(15),sqlx::query(sql).bind(&input.database).bind(&input.name).fetch_all(&pool)).await {
            Ok(Ok(rows)) => { if rows.len()>500 {report.warnings.push(format!("{relation}: results limited to 500"));} for row in rows.into_iter().take(500) { report.rows.push(Dependency{database:row.try_get_unchecked("db").map_err(|e|e.to_string())?,name:row.try_get_unchecked("obj").map_err(|e|e.to_string())?,kind:kind.into(),relation:relation.into()}); } },
            _ => report.warnings.push(format!("{relation} ({kind}): metadata unavailable on this server/account or request timed out.")),
        }
    }
    Ok(report)
}
