use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferPlan {
    connection_id: String,
    database: String,
    table: String,
    direction: Direction,
    format: Format,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Direction {
    Import,
    Export,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Format {
    Csv,
    Xlsx,
    Json,
    Sql,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferPreview {
    qualified_table: String,
    direction: Direction,
    format: Format,
    executable: bool,
}
fn quote(name: &str) -> Result<String, String> {
    if name.trim().is_empty() || name.chars().count() > 64 || name.chars().any(char::is_control) {
        return Err("Invalid table or database identifier.".into());
    }
    Ok(format!("`{}`", name.replace('`', "``")))
}
pub fn database_transfer_validate(input: TransferPlan) -> Result<TransferPreview, String> {
    if input.connection_id.trim().is_empty() {
        return Err("Connection required.".into());
    }
    Ok(TransferPreview {
        qualified_table: format!("{}.{}", quote(&input.database)?, quote(&input.table)?),
        direction: input.direction,
        format: input.format,
        executable: false,
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn identifiers() {
        assert_eq!(quote("a`b").unwrap(), "`a``b`");
        assert!(quote("").is_err());
        assert!(quote("a\0b").is_err());
        assert!(quote(&"a".repeat(65)).is_err());
    }
}
