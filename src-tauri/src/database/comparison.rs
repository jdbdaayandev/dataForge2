use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Endpoint { connection_id: String, database: String }
#[derive(Deserialize)]
pub struct ComparisonInput { source: Endpoint, target: Endpoint }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ComparisonInventory { source: Endpoint, target: Endpoint, source_only: Vec<String>, target_only: Vec<String>, common: Vec<String>, executable: bool }
fn validate(e: &Endpoint) -> Result<(), String> {
    if e.connection_id.trim().is_empty() || e.database.trim().is_empty() || e.database.chars().count() > 64 || e.database.chars().any(char::is_control) { return Err("Invalid comparison endpoint".into()); }
    Ok(())
}
async fn tables(e: &Endpoint) -> Result<BTreeSet<String>, String> {
    let pool = super::pool::get(&e.connection_id).await?;
    let exists: i64 = sqlx::query_scalar("SELECT CAST(COUNT(*) AS SIGNED) FROM information_schema.SCHEMATA WHERE BINARY SCHEMA_NAME = BINARY ?").bind(&e.database).fetch_one(&pool).await.map_err(|e| e.to_string())?;
    if exists == 0 { return Err("Database does not exist or is not visible".into()); }
    let names: Vec<String> = sqlx::query_scalar("SELECT TABLE_NAME FROM information_schema.TABLES WHERE BINARY TABLE_SCHEMA = BINARY ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME LIMIT 10001").bind(&e.database).fetch_all(&pool).await.map_err(|e| e.to_string())?;
    if names.len() > 10000 { return Err("Comparison exceeds 10000 tables per database".into()); }
    Ok(names.into_iter().collect())
}
fn classify(a: &BTreeSet<String>, b: &BTreeSet<String>) -> (Vec<String>, Vec<String>, Vec<String>) {
    (a.difference(b).cloned().collect(), b.difference(a).cloned().collect(), a.intersection(b).cloned().collect())
}
#[tauri::command]
pub async fn comparison_inventory(input: ComparisonInput) -> Result<ComparisonInventory, String> {
    validate(&input.source)?; validate(&input.target)?;
    if input.source.connection_id == input.target.connection_id && input.source.database == input.target.database { return Err("Select different comparison endpoints".into()); }
    let a = tables(&input.source).await?;
    let b = tables(&input.target).await?;
    let (source_only, target_only, common) = classify(&a, &b);
    Ok(ComparisonInventory { source: input.source, target: input.target, source_only, target_only, common, executable: false })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn partitions() {
        let a = ["a", "common"].into_iter().map(str::to_owned).collect();
        let b = ["b", "common"].into_iter().map(str::to_owned).collect();
        assert_eq!(classify(&a,&b), (vec!["a".to_owned()],vec!["b".to_owned()],vec!["common".to_owned()]));
    }
    #[test] fn case_sensitive() {
        let a = ["Users"].into_iter().map(str::to_owned).collect();
        let b = ["users"].into_iter().map(str::to_owned).collect();
        assert!(classify(&a,&b).2.is_empty());
    }
}
