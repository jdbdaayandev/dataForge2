use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Endpoint {
    connection_id: String,
    database: String,
}
#[derive(Deserialize)]
pub struct ComparisonInput {
    source: Endpoint,
    target: Endpoint,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ComparisonInventory {
    source: Endpoint,
    target: Endpoint,
    source_only: Vec<String>,
    target_only: Vec<String>,
    common: Vec<String>,
    executable: bool,
}
fn validate(e: &Endpoint) -> Result<(), String> {
    if e.connection_id.trim().is_empty()
        || e.database.trim().is_empty()
        || e.database.chars().count() > 64
        || e.database.chars().any(char::is_control)
    {
        return Err("Invalid comparison endpoint".into());
    }
    Ok(())
}
async fn tables(e: &Endpoint) -> Result<BTreeSet<String>, String> {
    let pool = super::pool::get(&e.connection_id).await?;
    let exists: i64 = sqlx::query_scalar("SELECT CAST(COUNT(*) AS SIGNED) FROM information_schema.SCHEMATA WHERE BINARY SCHEMA_NAME = BINARY ?").bind(&e.database).fetch_one(&pool).await.map_err(|e| e.to_string())?;
    if exists == 0 {
        return Err("Database does not exist or is not visible".into());
    }
    let names: Vec<String> = sqlx::query_scalar("SELECT TABLE_NAME FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA = BINARY ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME LIMIT 10001").bind(&e.database).fetch_all(&pool).await.map_err(|e| e.to_string())?;
    if names.len() > 10000 {
        return Err("Comparison exceeds 10000 tables per database".into());
    }
    Ok(names.into_iter().collect())
}
fn classify(a: &BTreeSet<String>, b: &BTreeSet<String>) -> (Vec<String>, Vec<String>, Vec<String>) {
    (
        a.difference(b).cloned().collect(),
        b.difference(a).cloned().collect(),
        a.intersection(b).cloned().collect(),
    )
}
#[tauri::command]
pub async fn comparison_inventory(input: ComparisonInput) -> Result<ComparisonInventory, String> {
    validate(&input.source)?;
    validate(&input.target)?;
    if input.source.connection_id == input.target.connection_id
        && input.source.database == input.target.database
    {
        return Err("Select different comparison endpoints".into());
    }
    let a = tables(&input.source).await?;
    let b = tables(&input.target).await?;
    let (source_only, target_only, common) = classify(&a, &b);
    Ok(ComparisonInventory {
        source: input.source,
        target: input.target,
        source_only,
        target_only,
        common,
        executable: false,
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn partitions() {
        let a = ["a", "common"].into_iter().map(str::to_owned).collect();
        let b = ["b", "common"].into_iter().map(str::to_owned).collect();
        assert_eq!(
            classify(&a, &b),
            (
                vec!["a".to_owned()],
                vec!["b".to_owned()],
                vec!["common".to_owned()]
            )
        );
    }
    #[test]
    fn case_sensitive() {
        let a = ["Users"].into_iter().map(str::to_owned).collect();
        let b = ["users"].into_iter().map(str::to_owned).collect();
        assert!(classify(&a, &b).2.is_empty());
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DefinitionDifference {
    table: String,
    status: String,
    source_ddl: Option<String>,
    target_ddl: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StructureResult {
    differences: Vec<DefinitionDifference>,
    executable: bool,
}
fn ident(s: &str) -> String {
    format!("`{}`", s.replace('`', "``"))
}
async fn ddl(e: &Endpoint, table: &str) -> Result<String, String> {
    let pool = super::pool::get(&e.connection_id).await?;
    let sql = format!("SHOW CREATE TABLE {}.{}", ident(&e.database), ident(table));
    let row: (String, String) = sqlx::query_as(&sql)
        .fetch_one(&pool)
        .await
        .map_err(|err| format!("{}: {}", table, err))?;
    Ok(row.1)
}
#[tauri::command]
pub async fn comparison_structure(input: ComparisonInput) -> Result<StructureResult, String> {
    let inventory = comparison_inventory(input).await?;
    let mut differences = Vec::new();
    let mut bytes = 0usize;
    for table in inventory
        .source_only
        .iter()
        .chain(inventory.common.iter())
        .chain(inventory.target_only.iter())
    {
        let source_ddl = if inventory.target_only.contains(table) {
            None
        } else {
            Some(ddl(&inventory.source, table).await?)
        };
        let target_ddl = if inventory.source_only.contains(table) {
            None
        } else {
            Some(ddl(&inventory.target, table).await?)
        };
        let status = match (&source_ddl, &target_ddl) {
            (Some(a), Some(b)) if a == b => "Identical",
            (Some(_), Some(_)) => "Different",
            (Some(_), None) => "Source only",
            _ => "Target only",
        };
        bytes +=
            source_ddl.as_ref().map_or(0, |s| s.len()) + target_ddl.as_ref().map_or(0, |s| s.len());
        if bytes > 16 * 1024 * 1024 {
            return Err("Structure comparison exceeds 16 MiB definition limit".into());
        }
        differences.push(DefinitionDifference {
            table: table.clone(),
            status: status.into(),
            source_ddl,
            target_ddl,
        });
    }
    Ok(StructureResult {
        differences,
        executable: false,
    })
}

#[derive(Deserialize)]
pub struct DetailInput {
    source: Endpoint,
    target: Endpoint,
    table: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataDifference {
    category: String,
    key: String,
    source: Option<String>,
    target: Option<String>,
    status: String,
}
type Metadata = std::collections::BTreeMap<(String, String), String>;
async fn metadata(e: &Endpoint, table: &str) -> Result<Metadata, String> {
    let pool = super::pool::get(&e.connection_id).await?;
    let mut result = Metadata::new();
    // JSON arrays preserve NULL versus empty strings and avoid delimiter ambiguity.
    // Fetch portable metadata as text; do not require server JSON functions.
    let queries = [
        (
            "Column",
            "SELECT COLUMN_NAME, CAST(ORDINAL_POSITION AS CHAR), COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA, CHARACTER_SET_NAME, COLLATION_NAME, COLUMN_COMMENT FROM information_schema.COLUMNS WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? ORDER BY ORDINAL_POSITION LIMIT 10001",
        ),
        (
            "Index",
            "SELECT INDEX_NAME, CAST(SEQ_IN_INDEX AS CHAR), COLUMN_NAME, CAST(NON_UNIQUE AS CHAR), INDEX_TYPE, CAST(SUB_PART AS CHAR), COLLATION, NULL, INDEX_COMMENT FROM information_schema.STATISTICS WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? ORDER BY INDEX_NAME, SEQ_IN_INDEX LIMIT 10001",
        ),
        (
            "Foreign key",
            "SELECT k.CONSTRAINT_NAME, CAST(k.ORDINAL_POSITION AS CHAR), k.COLUMN_NAME, CASE WHEN BINARY k.REFERENCED_TABLE_SCHEMA=BINARY k.TABLE_SCHEMA THEN '<current database>' ELSE k.REFERENCED_TABLE_SCHEMA END, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.UPDATE_RULE, r.DELETE_RULE, NULL FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON BINARY r.CONSTRAINT_SCHEMA=BINARY k.CONSTRAINT_SCHEMA AND BINARY r.CONSTRAINT_NAME=BINARY k.CONSTRAINT_NAME AND BINARY r.TABLE_NAME=BINARY k.TABLE_NAME WHERE BINARY k.TABLE_SCHEMA=BINARY ? AND BINARY k.TABLE_NAME=BINARY ? AND k.REFERENCED_TABLE_NAME IS NOT NULL LIMIT 10001",
        ),
        (
            "Constraint",
            "SELECT CONSTRAINT_NAME, '1', CONSTRAINT_TYPE, NULL, NULL, NULL, NULL, NULL, NULL FROM information_schema.TABLE_CONSTRAINTS WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? LIMIT 10001",
        ),
    ];
    for (category, sql) in queries {
        use sqlx::{Row, ValueRef};
        let rows = sqlx::query(sql)
            .bind(&e.database)
            .bind(table)
            .fetch_all(&pool)
            .await
            .map_err(|err| format!("{category}: {err}"))?;
        if rows.len() > 10000 {
            return Err("Metadata limit exceeded".into());
        }
        for row in rows {
            let name: String = row.try_get(0).map_err(|err| err.to_string())?;
            let position: String = row.try_get(1).map_err(|err| err.to_string())?;
            let mut fields = Vec::new();
            for i in 2..9 {
                let v: Option<String> =
                    if row.try_get_raw(i).map_err(|err| err.to_string())?.is_null() {
                        None
                    } else {
                        Some(row.try_get(i).map_err(|err| err.to_string())?)
                    };
                fields.push(v);
            }
            if category == "Column" {
                fields.insert(0, Some(position.clone()));
            }
            let key = if category == "Column" || category == "Constraint" {
                name
            } else {
                format!("{name} [{position}]")
            };
            let value = serde_json::to_string(&fields).map_err(|err| err.to_string())?;
            if result.insert((category.to_owned(), key), value).is_some() {
                return Err("Duplicate metadata key".into());
            }
        }
    }
    Ok(result)
}
#[tauri::command]
pub async fn comparison_details(input: DetailInput) -> Result<Vec<MetadataDifference>, String> {
    validate(&input.source)?;
    validate(&input.target)?;
    if input.source.connection_id == input.target.connection_id
        && input.source.database == input.target.database
    {
        return Err("Select different endpoints".into());
    }
    if input.table.is_empty()
        || input.table.chars().count() > 64
        || input.table.chars().any(char::is_control)
    {
        return Err("Invalid table".into());
    }
    let a_exists = tables(&input.source).await?.contains(&input.table);
    let b_exists = tables(&input.target).await?.contains(&input.table);
    if !a_exists && !b_exists {
        return Err("Table no longer exists".into());
    }
    let a = if a_exists {
        metadata(&input.source, &input.table).await?
    } else {
        Metadata::new()
    };
    let b = if b_exists {
        metadata(&input.target, &input.table).await?
    } else {
        Metadata::new()
    };
    let keys: BTreeSet<_> = a.keys().chain(b.keys()).cloned().collect();
    let mut bytes = 0usize;
    let mut output = Vec::new();
    for (category, key) in keys {
        let source = a.get(&(category.clone(), key.clone())).cloned();
        let target = b.get(&(category.clone(), key.clone())).cloned();
        let status = match (&source, &target) {
            (Some(x), Some(y)) if x == y => "Identical",
            (Some(_), Some(_)) => "Different",
            (Some(_), None) => "Source only",
            _ => "Target only",
        };
        bytes += category.len()
            + key.len()
            + source.as_ref().map_or(0, |v| v.len())
            + target.as_ref().map_or(0, |v| v.len());
        if bytes > 8 * 1024 * 1024 {
            return Err("Metadata exceeds 8 MiB limit".into());
        }
        output.push(MetadataDifference {
            category,
            key,
            source,
            target,
            status: status.into(),
        });
    }
    Ok(output)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSelection {
    table: String,
    source_ddl: String,
    sql: String,
}
#[derive(Deserialize)]
pub struct SyncInput {
    source: Endpoint,
    target: Endpoint,
    selected: Vec<CreateSelection>,
}
#[derive(Serialize)]
pub struct SyncOutcome {
    created: Vec<String>,
    error: Option<String>,
}
fn safe_create(table: &str, target: &str, definition: &str) -> Result<String, String> {
    if table.is_empty() || table.chars().count() > 64 || table.chars().any(char::is_control) {
        return Err("Invalid table name".into());
    }
    let prefix = format!("CREATE TABLE {} (", ident(table));
    let body = definition
        .strip_prefix(&prefix)
        .ok_or("Unsupported CREATE TABLE format")?;
    let upper = body.to_ascii_uppercase();
    // Deliberately stricter than SQL grammar: reject special options and comments.
    if [
        "REFERENCES",
        "FOREIGN",
        "TABLESPACE",
        "DIRECTORY",
        "PARTITION",
        "CONNECTION",
        "UNION",
        ";",
        "/*",
        "--",
        "#",
        "\\",
        "FEDERATED",
        "MERGE",
        "CONNECT",
    ]
    .iter()
    .any(|s| upper.contains(*s))
    {
        return Err("Unsupported definition; manual review required".into());
    }
    Ok(format!(
        "CREATE TABLE {}.{} ({};",
        ident(target),
        ident(table),
        body
    ))
}
#[tauri::command]
pub async fn comparison_sync_create(input: SyncInput) -> Result<SyncOutcome, String> {
    crate::licensing::require(crate::licensing::Feature::Synchronization).await?;

    validate(&input.source)?;
    validate(&input.target)?;
    if input.source.connection_id == input.target.connection_id
        && input.source.database == input.target.database
    {
        return Err("Select different endpoints".into());
    }
    if ["mysql", "sys", "information_schema", "performance_schema"]
        .iter()
        .any(|s| input.target.database.eq_ignore_ascii_case(s))
    {
        return Err("System database is protected".into());
    }
    if input.selected.is_empty() || input.selected.len() > 1000 {
        return Err("Select 1–1000 tables".into());
    }
    let source = tables(&input.source).await?;
    let target = tables(&input.target).await?;
    let mut seen = BTreeSet::new();
    let mut plan = Vec::new();
    for item in &input.selected {
        if !seen.insert(item.table.clone())
            || !source.contains(&item.table)
            || target.contains(&item.table)
        {
            return Err(format!("Stale selection: {}. Compare again.", item.table));
        }
        let current = ddl(&input.source, &item.table).await?;
        if current != item.source_ddl {
            return Err(format!("Source changed: {}. Compare again.", item.table));
        }
        let sql = safe_create(&item.table, &input.target.database, &current)?;
        if sql != item.sql {
            return Err("Preview differs from validated SQL".into());
        }
        plan.push((item.table.clone(), sql));
    }
    let pool = super::pool::get(&input.target.connection_id).await?;
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    conn.close_on_drop();
    let mut created = Vec::new();
    for (table, sql) in plan {
        // CREATE without IF NOT EXISTS never replaces an existing object.
        match tokio::time::timeout(
            std::time::Duration::from_secs(120),
            sqlx::query(&sql).execute(&mut *conn),
        )
        .await
        {
            Ok(Ok(_)) => created.push(table),
            Ok(Err(e)) => {
                return Ok(SyncOutcome {
                    created,
                    error: Some(format!("{}: {}", table, e)),
                });
            }
            Err(_) => {
                return Ok(SyncOutcome {
                    created,
                    error: Some(format!(
                        "{}: timed out; outcome uncertain. Refresh and compare again.",
                        table
                    )),
                });
            }
        }
    }
    Ok(SyncOutcome {
        created,
        error: None,
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataComparison {
    source_only: u64,
    target_only: u64,
    different: u64,
    identical: u64,
    samples: Vec<(String, String)>,
    fingerprints: std::collections::BTreeMap<String, (Option<String>, Option<String>)>,
}
// Initial engine: identical definitions and one integer primary key only.
async fn data_batch(
    pool: &sqlx::MySqlPool,
    base: &str,
    pk: &str,
    after: Option<i128>,
) -> Result<Vec<(String, String)>, String> {
    let sql = format!(
        "{} {} ORDER BY {} LIMIT 500",
        base,
        if after.is_some() {
            format!("WHERE {} > CAST(? AS DECIMAL(65,0))", pk)
        } else {
            String::new()
        },
        pk
    );
    let mut q = sqlx::query_as::<_, (String, String)>(&sql);
    if let Some(k) = after {
        q = q.bind(k.to_string());
    }
    tokio::time::timeout(std::time::Duration::from_secs(120), q.fetch_all(pool))
        .await
        .map_err(|_| "Data comparison batch timed out".to_owned())?
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn comparison_data(input: DetailInput) -> Result<DataComparison, String> {
    validate(&input.source)?;
    validate(&input.target)?;
    if input.source.connection_id == input.target.connection_id
        && input.source.database == input.target.database
    {
        return Err("Select different databases".into());
    }
    if !tables(&input.source).await?.contains(&input.table)
        || !tables(&input.target).await?.contains(&input.table)
    {
        return Err("Select a common base table".into());
    }
    if ddl(&input.source, &input.table).await? != ddl(&input.target, &input.table).await? {
        return Err("Table definitions must match exactly for this initial engine".into());
    }
    let a = super::pool::get(&input.source.connection_id).await?;
    let b = super::pool::get(&input.target.connection_id).await?;
    let cols:Vec<(String,String,String)>=sqlx::query_as("SELECT COLUMN_NAME,DATA_TYPE,COLUMN_KEY FROM information_schema.COLUMNS WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? ORDER BY ORDINAL_POSITION").bind(&input.source.database).bind(&input.table).fetch_all(&a).await.map_err(|e|e.to_string())?;
    let keys: Vec<_> = cols.iter().filter(|c| c.2 == "PRI").collect();
    if keys.len() != 1
        || !["tinyint", "smallint", "mediumint", "int", "bigint"].contains(&keys[0].1.as_str())
    {
        return Err("A single integer primary key is required".into());
    }
    if cols.len() > 512
        || cols.iter().any(|c| {
            ![
                "tinyint",
                "smallint",
                "mediumint",
                "int",
                "bigint",
                "decimal",
                "char",
                "varchar",
                "tinytext",
                "text",
                "mediumtext",
                "longtext",
                "binary",
                "varbinary",
                "tinyblob",
                "blob",
                "mediumblob",
                "longblob",
                "date",
                "datetime",
                "time",
                "year",
            ]
            .contains(&c.1.as_str())
        })
    {
        return Err("Unsupported column type or column count".into());
    }
    let pk = ident(&keys[0].0);
    let parts = cols
        .iter()
        .map(|c| format!("IFNULL(HEX(CAST({} AS BINARY)), 'NULL')", ident(&c.0)))
        .collect::<Vec<_>>()
        .join(",");
    let base = |e: &Endpoint| {
        format!(
            "SELECT CAST({} AS CHAR), SHA2(CONCAT_WS(':',{}),256) FROM {}.{}",
            pk,
            parts,
            ident(&e.database),
            ident(&input.table)
        )
    };
    let sa = base(&input.source);
    let sb = base(&input.target);
    let mut qa = std::collections::VecDeque::new();
    let mut qb = std::collections::VecDeque::new();
    let (mut ka, mut kb) = (None, None);
    let (mut ea, mut eb) = (false, false);
    let mut out = DataComparison {
        source_only: 0,
        target_only: 0,
        different: 0,
        identical: 0,
        samples: vec![],
        fingerprints: Default::default(),
    };
    loop {
        if qa.is_empty() && !ea {
            let rows = data_batch(&a, &sa, &pk, ka).await?;
            ea = rows.len() < 500;
            qa.extend(rows);
        }
        if qb.is_empty() && !eb {
            let rows = data_batch(&b, &sb, &pk, kb).await?;
            eb = rows.len() < 500;
            qb.extend(rows);
        }
        let parse = |s: &str| {
            s.parse::<i128>()
                .map_err(|_| "Invalid integer primary key".to_owned())
        };
        let x = qa.front().map(|r| parse(&r.0)).transpose()?;
        let y = qb.front().map(|r| parse(&r.0)).transpose()?;
        let (key, status, ah, bh) = match (x, y) {
            (None, None) => break,
            (Some(k), Some(l)) if k == l => {
                let ar = qa.pop_front().unwrap();
                let br = qb.pop_front().unwrap();
                ka = Some(k);
                kb = Some(l);
                if ar.1 == br.1 {
                    out.identical += 1;
                    continue;
                }
                out.different += 1;
                (k, "Different", Some(ar.1), Some(br.1))
            }
            (Some(k), other) if other.map_or(true, |l| k < l) => {
                let r = qa.pop_front().unwrap();
                ka = Some(k);
                out.source_only += 1;
                (k, "Source only", Some(r.1), None)
            }
            (_, Some(l)) => {
                let r = qb.pop_front().unwrap();
                kb = Some(l);
                out.target_only += 1;
                (l, "Target only", None, Some(r.1))
            }
            _ => return Err("Unexpected comparison state".into()),
        };
        if out.samples.len() < 200 {
            out.samples.push((key.to_string(), status.into()));
            out.fingerprints.insert(key.to_string(), (ah, bh));
        }
    }
    Ok(out)
}

#[derive(Deserialize)]
pub struct RecordInput {
    source: Endpoint,
    target: Endpoint,
    table: String,
    key: String,
}
#[derive(Serialize)]
pub struct RecordCell {
    hex: Option<String>,
    bytes: Option<i64>,
    digest: Option<String>,
}
#[derive(Serialize)]
pub struct RecordDetail {
    columns: Vec<String>,
    source: Option<Vec<RecordCell>>,
    target: Option<Vec<RecordCell>>,
}
async fn inspect_record(
    e: &Endpoint,
    table: &str,
    pk: &str,
    key: &str,
    columns: &[String],
) -> Result<Option<Vec<RecordCell>>, String> {
    use sqlx::Row;
    let pool = super::pool::get(&e.connection_id).await?;
    let fields=columns.iter().map(|c|{let q=ident(c);format!("HEX(LEFT(CAST({q} AS BINARY),1024)), CAST(OCTET_LENGTH(CAST({q} AS BINARY)) AS SIGNED), SHA2(CAST({q} AS BINARY),256)")}).collect::<Vec<_>>().join(",");
    let sql = format!(
        "SELECT {} FROM {}.{} WHERE {} = CAST(? AS DECIMAL(65,0)) LIMIT 1",
        fields,
        ident(&e.database),
        ident(table),
        ident(pk)
    );
    let row = tokio::time::timeout(
        std::time::Duration::from_secs(60),
        sqlx::query(&sql).bind(key).fetch_optional(&pool),
    )
    .await
    .map_err(|_| "Record inspection timed out".to_owned())?
    .map_err(|e| e.to_string())?;
    let Some(row) = row else { return Ok(None) };
    let mut cells = Vec::new();
    for i in 0..columns.len() {
        cells.push(RecordCell {
            hex: row.try_get(i * 3).map_err(|e| e.to_string())?,
            bytes: row.try_get(i * 3 + 1).map_err(|e| e.to_string())?,
            digest: row.try_get(i * 3 + 2).map_err(|e| e.to_string())?,
        });
    }
    Ok(Some(cells))
}
#[tauri::command]
pub async fn comparison_record(input: RecordInput) -> Result<RecordDetail, String> {
    validate(&input.source)?;
    validate(&input.target)?;
    if input.source.connection_id == input.target.connection_id
        && input.source.database == input.target.database
    {
        return Err("Select different databases".into());
    }
    let k = input
        .key
        .parse::<i128>()
        .map_err(|_| "Invalid integer key".to_owned())?;
    if k.to_string() != input.key || k < i64::MIN as i128 || k > u64::MAX as i128 {
        return Err("Invalid integer key".into());
    }
    if !tables(&input.source).await?.contains(&input.table)
        || !tables(&input.target).await?.contains(&input.table)
    {
        return Err("Select a common base table".into());
    }
    if ddl(&input.source, &input.table).await? != ddl(&input.target, &input.table).await? {
        return Err("Definitions changed; compare again".into());
    }
    let pool = super::pool::get(&input.source.connection_id).await?;
    let cols:Vec<(String,String,String)>=sqlx::query_as("SELECT COLUMN_NAME,DATA_TYPE,COLUMN_KEY FROM information_schema.COLUMNS WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? ORDER BY ORDINAL_POSITION").bind(&input.source.database).bind(&input.table).fetch_all(&pool).await.map_err(|e|e.to_string())?;
    let keys: Vec<_> = cols.iter().filter(|c| c.2 == "PRI").collect();
    if keys.len() != 1
        || !["tinyint", "smallint", "mediumint", "int", "bigint"].contains(&keys[0].1.as_str())
        || cols.len() > 512
    {
        return Err("Unsupported table definition".into());
    }
    let columns: Vec<String> = cols.iter().map(|c| c.0.clone()).collect();
    let source = inspect_record(
        &input.source,
        &input.table,
        &keys[0].0,
        &input.key,
        &columns,
    )
    .await?;
    let target = inspect_record(
        &input.target,
        &input.table,
        &keys[0].0,
        &input.key,
        &columns,
    )
    .await?;
    Ok(RecordDetail {
        columns,
        source,
        target,
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DataSyncInput {
    source: Endpoint,
    target: Endpoint,
    table: String,
    selected: Vec<SyncRecord>,
    allow_delete: bool,
}
#[derive(Deserialize)]
struct SyncRecord {
    key: String,
    source: Option<String>,
    target: Option<String>,
}
#[derive(Serialize)]
pub struct DataSyncOutcome {
    inserted: u32,
    updated: u32,
    deleted: u32,
}
async fn sync_hash(
    conn: &mut sqlx::MySqlConnection,
    name: &str,
    pk: &str,
    parts: &str,
    key: &str,
    lock: bool,
) -> Result<Option<String>, String> {
    let sql = format!(
        "SELECT SHA2(CONCAT_WS(':',{}),256) FROM {} WHERE {}=CAST(? AS DECIMAL(65,0)){}",
        parts,
        name,
        pk,
        if lock { " FOR UPDATE" } else { "" }
    );
    sqlx::query_scalar(&sql)
        .bind(key)
        .fetch_optional(conn)
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn comparison_sync_data(input: DataSyncInput) -> Result<DataSyncOutcome, String> {
    crate::licensing::require(crate::licensing::Feature::Synchronization).await?;

    validate(&input.source)?;
    validate(&input.target)?;
    if input.source.connection_id == input.target.connection_id
        && input.source.database == input.target.database
    {
        return Err("Select distinct endpoints".into());
    }
    if ["mysql", "sys", "information_schema", "performance_schema"]
        .iter()
        .any(|x| input.target.database.eq_ignore_ascii_case(x))
    {
        return Err("Protected database".into());
    }
    if input.selected.is_empty() || input.selected.len() > 200 {
        return Err("Select 1–200 records".into());
    }
    if !tables(&input.source).await?.contains(&input.table)
        || !tables(&input.target).await?.contains(&input.table)
    {
        return Err("Select common base table".into());
    }
    if ddl(&input.source, &input.table).await? != ddl(&input.target, &input.table).await? {
        return Err("Definitions differ; compare again".into());
    }
    let a = super::pool::get(&input.source.connection_id).await?;
    let b = super::pool::get(&input.target.connection_id).await?;
    let cols:Vec<(String,String,String,String)>=sqlx::query_as("SELECT COLUMN_NAME,DATA_TYPE,COLUMN_KEY,EXTRA FROM information_schema.COLUMNS WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ? ORDER BY ORDINAL_POSITION").bind(&input.source.database).bind(&input.table).fetch_all(&a).await.map_err(|e|e.to_string())?;
    let keys: Vec<_> = cols.iter().filter(|c| c.2 == "PRI").collect();
    if keys.len() != 1
        || !["tinyint", "smallint", "mediumint", "int", "bigint"].contains(&keys[0].1.as_str())
        || cols.len() > 512
        || cols.iter().any(|c| {
            !c.3.is_empty() && c.3 != "auto_increment"
                || ![
                    "tinyint",
                    "smallint",
                    "mediumint",
                    "int",
                    "bigint",
                    "decimal",
                    "char",
                    "varchar",
                    "tinytext",
                    "text",
                    "mediumtext",
                    "longtext",
                    "binary",
                    "varbinary",
                    "tinyblob",
                    "blob",
                    "mediumblob",
                    "longblob",
                    "date",
                    "datetime",
                    "time",
                    "year",
                ]
                .contains(&c.1.as_str())
        })
    {
        return Err("Unsupported writable definition".into());
    }
    let pk = ident(&keys[0].0);
    let names = cols.iter().map(|c| ident(&c.0)).collect::<Vec<_>>();
    let parts = names
        .iter()
        .map(|q| format!("IFNULL(HEX(CAST({q} AS BINARY)), 'NULL')"))
        .collect::<Vec<_>>()
        .join(",");
    let src = format!("{}.{}", ident(&input.source.database), ident(&input.table));
    let dst = format!("{}.{}", ident(&input.target.database), ident(&input.table));
    let mut seen = BTreeSet::new();
    for r in &input.selected {
        let k = r.key.parse::<i128>().map_err(|_| "Invalid key")?;
        if k.to_string() != r.key
            || k < i64::MIN as i128
            || k > u64::MAX as i128
            || !seen.insert(&r.key)
            || r.source == r.target
            || r.source.is_none() && !input.allow_delete
        {
            return Err("Invalid selection or delete not authorized".into());
        }
    }
    let mut ac = a.acquire().await.map_err(|e| e.to_string())?;
    let mut bc = b.acquire().await.map_err(|e| e.to_string())?;
    ac.close_on_drop();
    bc.close_on_drop();
    sqlx::query("SET SESSION sql_mode='STRICT_ALL_TABLES,NO_AUTO_VALUE_ON_ZERO'")
        .execute(&mut *bc)
        .await
        .map_err(|e| e.to_string())?;
    use sqlx::Acquire;
    let mut tx = bc.begin().await.map_err(|e| e.to_string())?;
    let work = async {
        // Acquire metadata lock before checking engine and side effects.
        sqlx::query(&format!("SELECT {} FROM {} LIMIT 0 FOR UPDATE", pk, dst))
            .execute(&mut *tx)
            .await
            .map_err(|e| e.to_string())?;
        let engine:String=sqlx::query_scalar("SELECT ENGINE FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA=BINARY ? AND BINARY TABLE_NAME=BINARY ?").bind(&input.target.database).bind(&input.table).fetch_one(&mut *tx).await.map_err(|e|e.to_string())?;
        if !engine.eq_ignore_ascii_case("InnoDB") {
            return Err("Target must be InnoDB".to_owned());
        }
        let side:i64=sqlx::query_scalar("SELECT CAST((SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA=? AND EVENT_OBJECT_TABLE=?)+(SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE WHERE (TABLE_SCHEMA=? AND TABLE_NAME=? AND REFERENCED_TABLE_NAME IS NOT NULL) OR (REFERENCED_TABLE_SCHEMA=? AND REFERENCED_TABLE_NAME=?)) AS SIGNED)").bind(&input.target.database).bind(&input.table).bind(&input.target.database).bind(&input.table).bind(&input.target.database).bind(&input.table).fetch_one(&mut *tx).await.map_err(|e|e.to_string())?;
        if side != 0 {
            return Err("Visible triggers or foreign keys require manual synchronization".into());
        }
        let mut out = DataSyncOutcome {
            inserted: 0,
            updated: 0,
            deleted: 0,
        };
        for r in &input.selected {
            if sync_hash(&mut *ac, &src, &pk, &parts, &r.key, false).await? != r.source
                || sync_hash(&mut *tx, &dst, &pk, &parts, &r.key, true).await? != r.target
            {
                return Err(format!("Record {} changed; compare again", r.key));
            }
            if r.source.is_none() {
                let q = format!("DELETE FROM {} WHERE {}=CAST(? AS DECIMAL(65,0))", dst, pk);
                let n = sqlx::query(&q)
                    .bind(&r.key)
                    .execute(&mut *tx)
                    .await
                    .map_err(|e| e.to_string())?
                    .rows_affected();
                if n != 1 {
                    return Err("Unexpected delete count".into());
                }
                out.deleted += 1;
                continue;
            }
            // Bound the full record before fetching, never write truncated previews.
            let lengths = names
                .iter()
                .map(|q| format!("IFNULL(OCTET_LENGTH(CAST({q} AS BINARY)),0)"))
                .collect::<Vec<_>>()
                .join("+");
            let q = format!(
                "SELECT {} FROM {} WHERE {}=CAST(? AS DECIMAL(65,0)) AND ({})<=1048576",
                names
                    .iter()
                    .map(|q| format!("HEX(CAST({q} AS BINARY))"))
                    .collect::<Vec<_>>()
                    .join(","),
                src,
                pk,
                lengths
            );
            use sqlx::Row;
            let row = sqlx::query(&q)
                .bind(&r.key)
                .fetch_optional(&mut *ac)
                .await
                .map_err(|e| e.to_string())?
                .ok_or("Source missing or exceeds 1 MiB")?;
            let values: Vec<Option<String>> = (0..names.len())
                .map(|i| row.try_get(i))
                .collect::<Result<_, _>>()
                .map_err(|e| e.to_string())?;
            if r.target.is_none() {
                let q = format!(
                    "INSERT INTO {} ({}) VALUES ({})",
                    dst,
                    names.join(","),
                    vec!["UNHEX(?)"; names.len()].join(",")
                );
                let mut stmt = sqlx::query(&q);
                for v in &values {
                    stmt = stmt.bind(v.as_deref());
                }
                stmt.execute(&mut *tx).await.map_err(|e| e.to_string())?;
                out.inserted += 1;
            } else {
                let q = format!(
                    "UPDATE {} SET {} WHERE {}=CAST(? AS DECIMAL(65,0))",
                    dst,
                    names
                        .iter()
                        .map(|q| format!("{}=UNHEX(?)", q))
                        .collect::<Vec<_>>()
                        .join(","),
                    pk
                );
                let mut stmt = sqlx::query(&q);
                for v in &values {
                    stmt = stmt.bind(v.as_deref());
                }
                stmt.bind(&r.key)
                    .execute(&mut *tx)
                    .await
                    .map_err(|e| e.to_string())?;
                out.updated += 1;
            }
            if sync_hash(&mut *tx, &dst, &pk, &parts, &r.key, true).await? != r.source {
                return Err("Written value differs from comparison; rolling back".into());
            }
        }
        Ok(out)
    };
    match tokio::time::timeout(std::time::Duration::from_secs(120), work).await {
        Ok(Ok(out)) => {
            tx.commit()
                .await
                .map_err(|e| format!("Commit outcome uncertain; compare again: {e}"))?;
            Ok(out)
        }
        other => {
            let msg = match other {
                Ok(Err(e)) => e,
                _ => "Synchronization timed out".into(),
            };
            tx.rollback()
                .await
                .map_err(|e| format!("{msg}; rollback uncertain: {e}"))?;
            Err(msg)
        }
    }
}

#[tauri::command]
pub async fn comparison_save_report(
    app: tauri::AppHandle,
    kind: String,
    content: String,
) -> Result<String, String> {
    use std::io::Write;
    let folder = match kind.as_str() {
        "structure" => "Reports/StructureComparison",
        "data" => "Reports/DataComparison",
        _ => return Err("Invalid report category".into()),
    };
    if content.len() > 8 * 1024 * 1024 {
        return Err("Report exceeds 8 MiB".into());
    }
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let path = super::workspace::root(&app)?
        .join(folder)
        .join(format!("comparison-{stamp}.json"));
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&path)
        .map_err(|e| e.to_string())?;
    if let Err(e) = file
        .write_all(content.as_bytes())
        .and_then(|_| file.sync_all())
    {
        drop(file);
        let _ = std::fs::remove_file(&path);
        return Err(e.to_string());
    }
    path.into_os_string()
        .into_string()
        .map_err(|_| "Report saved, but path is not Unicode".into())
}
