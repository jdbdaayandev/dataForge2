use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, PartialEq, Eq, PartialOrd, Ord, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum RiskLevel {
    Low,
    Moderate,
    High,
    Unknown,
    Critical,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisInput {
    pub sql: String,
}
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Assessment {
    pub risk: RiskLevel,
    pub score: u8,
    pub statement_kind: String,
    pub requires_confirmation: bool,
    pub reasons: Vec<String>,
    pub analysis_complete: bool,
}

// Scan only ASCII syntax; UTF-8 bytes inside identifiers are never sliced.
// Ambiguous SQL modes are deliberately rejected rather than guessed.
fn tokens(sql: &str) -> Result<Vec<Vec<String>>, &'static str> {
    let b = sql.as_bytes();
    let mut i = 0;
    let mut first = Vec::new();
    let mut out = Vec::new();
    while i < b.len() {
        match b[i] {
            c if c.is_ascii_whitespace() => i += 1,
            b'#' => {
                while i < b.len() && b[i] != b'\n' && b[i] != b'\r' {
                    i += 1;
                }
            }
            b'-' if b.get(i + 1) == Some(&b'-')
                && b.get(i + 2)
                    .map_or(false, |c| c.is_ascii_whitespace() || c.is_ascii_control()) =>
            {
                while i < b.len() && b[i] != b'\n' && b[i] != b'\r' {
                    i += 1;
                }
            }
            b'/' if b.get(i + 1) == Some(&b'*') => {
                if b.get(i + 2) == Some(&b'+') {
                    return Err("Optimizer hints require review.");
                }
                if b.get(i + 2) == Some(&b'!')
                    || (matches!(b.get(i + 2), Some(b'M') | Some(b'm'))
                        && b.get(i + 3) == Some(&b'!'))
                {
                    return Err("Executable version comments require server-aware analysis.");
                }
                i += 2;
                while i + 1 < b.len() && &b[i..i + 2] != b"*/" {
                    if &b[i..i + 2] == b"/*" {
                        return Err("Nested comments are ambiguous.");
                    }
                    i += 1;
                }
                if i + 1 >= b.len() {
                    return Err("Unterminated block comment.");
                }
                i += 2;
            }
            b'\'' | b'"' | b'`' => {
                let q = b[i];
                first.push(
                    if q == b'`' {
                        "<IDENTIFIER>"
                    } else {
                        "<QUOTED>"
                    }
                    .into(),
                );
                i += 1;
                loop {
                    if i >= b.len() {
                        return Err("Unterminated quoted token.");
                    }
                    if b[i] == b'\\' {
                        return Err("Backslash in quoted token depends on SQL mode.");
                    }
                    if b[i] == q {
                        i += 1;
                        if b.get(i) == Some(&q) {
                            i += 1;
                            continue;
                        }
                        break;
                    }
                    i += 1;
                }
            }
            b';' => {
                if !first.is_empty() {
                    out.push(std::mem::take(&mut first));
                }
                if out.len() > 256 {
                    return Err("Too many statements for advisory analysis.");
                }
                i += 1;
            }
            b'(' | b')' | b'=' | b'*' | b',' | b'.' | b'<' | b'>' | b'!' | b'+' | b'-' | b'/'
            | b'%' => {
                first.push((b[i] as char).to_string());
                i += 1;
            }
            c if c.is_ascii_alphanumeric() || c == b'_' || c == b'$' => {
                let start = i;
                while i < b.len() && (b[i].is_ascii_alphanumeric() || b[i] == b'_' || b[i] == b'$')
                {
                    i += 1;
                }
                first.push(sql[start..i].to_ascii_uppercase());
            }
            _ => {
                first.push("<OTHER>".into());
                i += 1;
            }
        }
    }
    if !first.is_empty() {
        out.push(first);
    }
    if out.len() > 256 {
        return Err("Too many statements for advisory analysis.");
    }
    Ok(out)
}

#[cfg(test)]
fn prefixes(sql: &str) -> Result<Vec<String>, &'static str> {
    Ok(tokens(sql)?.into_iter().map(|t| t[0].clone()).collect())
}

fn destructive(t: &[String]) -> Option<&'static str> {
    let has = |word: &str| t.iter().any(|v| v == word);
    let pair = |a: &str, b: &str| t.windows(2).any(|w| w[0] == a && w[1] == b);
    match t[0].as_str() {
        "DROP" | "TRUNCATE" => Some("Destructive DDL may permanently remove data or objects."),
        "ALTER" if has("DROP") || has("DISCARD") || has("TRUNCATE") => {
            Some("ALTER contains a potentially destructive operation.")
        }
        "CREATE" if pair("OR", "REPLACE") => {
            Some("CREATE OR REPLACE may replace an existing object.")
        }
        "GRANT" | "REVOKE" => Some("Privilege changes can alter database access."),
        "RESET" | "SHUTDOWN" | "PURGE" | "KILL" => {
            Some("Administrative operation may disrupt service or remove server state.")
        }
        "SELECT" if pair("INTO", "OUTFILE") || pair("INTO", "DUMPFILE") => {
            Some("SELECT may write a file on the database server.")
        }
        "SET" if has("GLOBAL") || has("PERSIST") || has("PERSIST_ONLY") => {
            Some("SET may change server-wide configuration.")
        }
        "INSTALL" | "UNINSTALL" => {
            Some("Server extension changes may affect security or availability.")
        }
        _ => None,
    }
}

// Only a top-level WHERE can constrain the outer modification.
fn modification_risk(t: &[String]) -> Option<(RiskLevel, &'static str)> {
    if !matches!(t[0].as_str(), "UPDATE" | "DELETE") {
        return None;
    }
    let mut depth = 0usize;
    let mut where_at = None;
    for (i, token) in t.iter().enumerate().skip(1) {
        match token.as_str() {
            "(" => depth += 1,
            ")" => {
                if depth == 0 {
                    return Some((
                        RiskLevel::Critical,
                        "Unbalanced modification syntax; scope cannot be verified.",
                    ));
                }
                depth -= 1;
            }
            "WHERE" if depth == 0 && where_at.is_none() => where_at = Some(i),
            _ => {}
        }
    }
    if depth != 0 {
        return Some((
            RiskLevel::Critical,
            "Unbalanced modification syntax; scope cannot be verified.",
        ));
    }
    let Some(i) = where_at else {
        return Some((
            RiskLevel::Critical,
            "No outer WHERE clause detected. The modification may affect every row or all matching joined rows.",
        ));
    };
    let predicate: Vec<&str> = t[i + 1..]
        .iter()
        .map(String::as_str)
        .take_while(|v| !matches!(*v, "ORDER" | "LIMIT"))
        .collect();
    let flat: Vec<&str> = predicate
        .iter()
        .copied()
        .filter(|v| !matches!(*v, "(" | ")"))
        .collect();
    if flat.is_empty()
        || matches!(
            flat.as_slice(),
            ["TRUE"] | ["1"] | ["1", "=", "1"] | ["0", "=", "0"]
        )
    {
        return Some((
            RiskLevel::Critical,
            "WHERE is empty or resembles an unrestricted constant predicate.",
        ));
    }
    Some((
        RiskLevel::High,
        "Outer WHERE detected; predicate selectivity and affected rows are not verified.",
    ))
}

// Conservative expression grammar. Only unqualified native functions are allowed.
fn safe_function(s: &str) -> bool {
    matches!(
        s,
        "COUNT"
            | "SUM"
            | "AVG"
            | "MIN"
            | "MAX"
            | "ROUND"
            | "ABS"
            | "CEIL"
            | "CEILING"
            | "FLOOR"
            | "MOD"
            | "NULLIF"
            | "IFNULL"
            | "COALESCE"
            | "IF"
            | "CONCAT"
            | "LENGTH"
            | "CHAR_LENGTH"
            | "TRIM"
            | "LOWER"
            | "UPPER"
            | "NOW"
            | "CURDATE"
            | "DATE"
            | "YEAR"
            | "MONTH"
            | "DAY"
            | "DATABASE"
            | "VERSION"
            | "CURRENT_USER"
            | "USER"
            | "SESSION_USER"
            | "SYSTEM_USER"
            | "HEX"
            | "UNHEX"
    )
}
fn number(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit())
}
fn name(s: &str) -> bool {
    s == "<IDENTIFIER>"
        || (!s.is_empty()
            && s.as_bytes()[0].is_ascii_alphabetic()
            && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
            && !matches!(
                s,
                "INTO"
                    | "FROM"
                    | "FOR"
                    | "LOCK"
                    | "PROCEDURE"
                    | "OUTFILE"
                    | "DUMPFILE"
                    | "SELECT"
                    | "LIMIT"
                    | "WHERE"
                    | "UNION"
                    | "AS"
                    | "AND"
                    | "OR"
                    | "ORDER"
                    | "GROUP"
                    | "HAVING"
                    | "JOIN"
                    | "UPDATE"
                    | "IN"
                    | "IS"
                    | "NOT"
            ))
}
struct ReadParser<'a> {
    t: &'a [String],
    i: usize,
}
impl<'a> ReadParser<'a> {
    fn peek(&self) -> &str {
        self.t.get(self.i).map(String::as_str).unwrap_or("")
    }
    fn eat(&mut self, s: &str) -> bool {
        if self.peek() == s {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn ident(&mut self) -> bool {
        if name(self.peek()) {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn qualified(&mut self) -> bool {
        self.ident() && (!self.eat(".") || self.ident())
    }
    fn charset(&mut self) -> bool {
        if matches!(
            self.peek(),
            "UTF8" | "UTF8MB3" | "UTF8MB4" | "LATIN1" | "ASCII" | "BINARY"
        ) {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn atom(&mut self, depth: usize) -> bool {
        if depth > 32 {
            return false;
        }
        if self.eat("(") {
            return self.expr(depth + 1) && self.eat(")");
        }
        if number(self.peek()) {
            self.i += 1;
            if self.eat(".") {
                if !number(self.peek()) {
                    return false;
                }
                self.i += 1;
            }
            return true;
        }
        if self.eat("<QUOTED>") {
            return true;
        }
        if matches!(self.peek(), "CAST" | "CONVERT")
            && self.t.get(self.i + 1).map(String::as_str) == Some("(")
        {
            let cast = self.peek() == "CAST";
            self.i += 2;
            if !self.expr(depth + 1) {
                return false;
            }
            if cast {
                if !self.eat("AS")
                    || !matches!(
                        self.peek(),
                        "CHAR" | "SIGNED" | "UNSIGNED" | "DATE" | "DATETIME" | "TIME" | "BINARY"
                    )
                {
                    return false;
                }
                let char_type = self.peek() == "CHAR";
                self.i += 1;
                if char_type && self.eat("CHARACTER") {
                    if !self.eat("SET") || !self.charset() {
                        return false;
                    }
                }
            } else if !self.eat("USING") || !self.charset() {
                return false;
            }
            return self.eat(")");
        }
        if safe_function(self.peek()) && self.t.get(self.i + 1).map(String::as_str) == Some("(") {
            let count = self.peek() == "COUNT";
            self.i += 2;
            if self.eat(")") {
                return true;
            }
            if count && self.eat("*") {
                return self.eat(")");
            }
            if !self.expr(depth + 1) {
                return false;
            }
            while self.eat(",") {
                if !self.expr(depth + 1) {
                    return false;
                }
            }
            return self.eat(")");
        }
        self.qualified()
    }
    fn expr(&mut self, depth: usize) -> bool {
        if !self.atom(depth) {
            return false;
        }
        while matches!(self.peek(), "+" | "-" | "*" | "/" | "%") {
            self.i += 1;
            if !self.atom(depth) {
                return false;
            }
        }
        true
    }
    fn predicate(&mut self) -> bool {
        if !self.expr(0) {
            return false;
        }
        if self.eat("=") {
        } else if self.eat("<") {
            if !self.eat("=") {
                self.eat(">");
            }
        } else if self.eat(">") {
            self.eat("=");
        } else if self.eat("!") {
            if !self.eat("=") {
                return false;
            }
        } else {
            return false;
        }
        self.expr(0)
    }
}
fn simple_select(t: &[String]) -> bool {
    if t.first().map(String::as_str) != Some("SELECT") {
        return false;
    }
    // Preserve the existing explicit benchmark-only standalone SLEEP exception.
    if t.len() == 5 && t[1] == "SLEEP" && t[2] == "(" && number(&t[3]) && t[4] == ")" {
        return true;
    }
    if t.len() == 7
        && t[1] == "SLEEP"
        && t[2] == "("
        && number(&t[3])
        && t[4] == "."
        && number(&t[5])
        && t[6] == ")"
    {
        return true;
    }
    let mut p = ReadParser { t, i: 1 };
    // Preserve conservative handling of standalone quoted literals.
    if p.peek() == "<QUOTED>" && t.len() == 2 {
        return false;
    }
    loop {
        if !p.eat("*") && !p.expr(0) {
            return false;
        }
        if p.eat("AS") && !p.ident() {
            return false;
        }
        if !p.eat(",") {
            break;
        }
    }
    if p.eat("FROM") {
        if !p.qualified() {
            return false;
        }
        if p.eat("WHERE") {
            if !p.predicate() {
                return false;
            }
            while p.eat("AND") {
                if !p.predicate() {
                    return false;
                }
            }
        }
        if p.eat("ORDER") {
            if !p.eat("BY") {
                return false;
            }
            loop {
                if !p.qualified() {
                    return false;
                }
                if !p.eat("ASC") {
                    p.eat("DESC");
                }
                if !p.eat(",") {
                    break;
                }
            }
        }
        if p.eat("LIMIT") {
            if !number(p.peek()) {
                return false;
            }
            p.i += 1;
        }
    }
    p.i == t.len()
}

fn analyze(sql: &str) -> Assessment {
    let kinds = match tokens(sql) {
        Ok(k) if !k.is_empty() => k,
        Ok(_) => return unknown("No executable statement found."),
        Err(e) => return unknown(e),
    };
    let mut risk = RiskLevel::Low;
    let mut reasons = Vec::new();
    for (i, t) in kinds.iter().enumerate() {
        let k = &t[0];
        let (r, reason) = if let Some(reason) = destructive(t) {
            (RiskLevel::Critical, reason)
        } else if let Some(result) = modification_risk(t) {
            result
        } else {
            match k.as_str() {
                "DROP" | "TRUNCATE" => (RiskLevel::Critical, "Potential destructive DDL."),
                "DELETE" | "UPDATE" | "ALTER" | "REPLACE" | "RENAME" | "GRANT" | "REVOKE"
                | "LOAD" => (
                    RiskLevel::High,
                    "Potential data, schema or privilege modification.",
                ),
                "INSERT" | "CREATE" => (RiskLevel::Moderate, "Potential database modification."),
                "SHOW" | "DESCRIBE" | "DESC" => (
                    RiskLevel::Low,
                    "Metadata-like statement; syntax and privileges not verified.",
                ),
                "SELECT" if simple_select(t) => (
                    RiskLevel::Low,
                    "Simple SELECT syntax; underlying object behavior is not verified.",
                ),
                "SELECT" | "EXPLAIN" => (
                    RiskLevel::Unknown,
                    "Read-like statement may have side effects; not certified safe.",
                ),
                _ => (
                    RiskLevel::Unknown,
                    "Unsupported or context-dependent statement.",
                ),
            }
        };
        risk = risk.max(r);
        reasons.push(format!("Statement {} ({}): {}", i + 1, k, reason));
    }
    if kinds.len() > 1 {
        reasons.push(
            "Multiple statement segments detected; compound SQL bodies are not parsed.".into(),
        );
    }
    Assessment {
        risk,
        score: score(risk),
        statement_kind: if kinds.len() == 1 {
            kinds[0][0].clone()
        } else {
            "MULTIPLE".into()
        },
        requires_confirmation: risk != RiskLevel::Low || !kinds.iter().all(|t| simple_select(t)),
        reasons,
        analysis_complete: false,
    }
}
fn unknown(reason: &str) -> Assessment {
    Assessment {
        risk: RiskLevel::Unknown,
        score: score(RiskLevel::Unknown),
        statement_kind: "UNKNOWN".into(),
        requires_confirmation: true,
        reasons: vec![reason.into()],
        analysis_complete: false,
    }
}
#[tauri::command]
pub fn guardian_analyze(input: AnalysisInput) -> Result<Assessment, String> {
    if input.sql.trim().is_empty() {
        return Err("SQL is empty.".into());
    }
    if input.sql.len() > 1024 * 1024 {
        return Err("SQL exceeds the 1 MiB analysis limit.".into());
    }
    Ok(analyze(&input.sql))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn destructive() {
        assert_eq!(analyze("/* note */ DROP TABLE t").risk, RiskLevel::Critical);
    }
    #[test]
    fn mixed() {
        assert_eq!(analyze("SELECT 1; DROP TABLE t").risk, RiskLevel::Critical);
    }
    #[test]
    fn quoted() {
        assert_eq!(
            prefixes("SELECT 'a; DROP TABLE t', `a;b`, 'it''s'").unwrap(),
            vec!["SELECT"]
        );
    }
    #[test]
    fn comments() {
        assert_eq!(
            prefixes("-- note\n# hi\nSHOW FULL COLUMNS FROM t").unwrap(),
            vec!["SHOW"]
        );
    }
    #[test]
    fn executable_comment() {
        assert_eq!(analyze("/*!50000 DROP TABLE t */").risk, RiskLevel::Unknown);
        assert!(prefixes("/*M! DROP TABLE t */").is_err());
    }
    #[test]
    fn ambiguous() {
        assert!(prefixes("SELECT 'a\\b'").is_err());
        assert!(prefixes("SELECT 'a").is_err());
        assert!(prefixes("/* open").is_err());
    }
    #[test]
    fn no_certification() {
        let a = analyze("SHOW TABLES");
        assert!(a.requires_confirmation);
        assert!(!a.analysis_complete);
    }
    #[test]
    fn unknown_dominates() {
        assert_eq!(
            analyze("CALL p(); INSERT INTO t VALUES (1)").risk,
            RiskLevel::Unknown
        );
    }
    #[test]
    fn alter_drop() {
        assert_eq!(
            analyze("ALTER TABLE t DROP COLUMN c").risk,
            RiskLevel::Critical
        );
    }
    #[test]
    fn alter_partition() {
        assert_eq!(
            analyze("ALTER TABLE t TRUNCATE PARTITION p").risk,
            RiskLevel::Critical
        );
    }
    #[test]
    fn replace_object() {
        assert_eq!(
            analyze("CREATE OR REPLACE VIEW v AS SELECT 1").risk,
            RiskLevel::Critical
        );
    }
    #[test]
    fn admin() {
        for sql in [
            "RESET MASTER",
            "PURGE BINARY LOGS BEFORE NOW()",
            "SHUTDOWN",
            "KILL 1",
            "GRANT SELECT ON t TO u",
            "SET GLOBAL x=1",
            "UNINSTALL PLUGIN p",
        ] {
            assert_eq!(analyze(sql).risk, RiskLevel::Critical);
        }
    }
    #[test]
    fn file_write() {
        assert_eq!(
            analyze("SELECT 1 INTO OUTFILE 'x'").risk,
            RiskLevel::Critical
        );
    }
    #[test]
    fn literal_not_keyword() {
        assert_eq!(
            analyze("ALTER TABLE t COMMENT 'DROP'").risk,
            RiskLevel::High
        );
        assert_eq!(analyze("SELECT 'INTO OUTFILE'").risk, RiskLevel::Unknown);
    }
    #[test]
    fn missing_where() {
        for sql in [
            "UPDATE t SET x=1",
            "DELETE FROM t LIMIT 1",
            "UPDATE t SET x=(SELECT x FROM s WHERE id=1)",
            "DELETE FROM t /* WHERE id=1 */",
            "UPDATE t SET x='WHERE'",
            "UPDATE t SET x=1 WHERE TRUE",
            "DELETE FROM t WHERE (1=1)",
        ] {
            assert_eq!(analyze(sql).risk, RiskLevel::Critical, "{}", sql);
        }
    }
    #[test]
    fn outer_where() {
        for sql in [
            "UPDATE t SET x=1 WHERE id=2",
            "DELETE FROM t WHERE id IN (SELECT id FROM s WHERE x=1)",
        ] {
            assert_eq!(analyze(sql).risk, RiskLevel::High);
        }
    }
    #[test]
    fn mixed_modification() {
        assert_eq!(
            analyze("SHOW TABLES; DELETE FROM t").risk,
            RiskLevel::Critical
        );
    }
    #[test]
    fn simple_reads() {
        for sql in [
            "SELECT 1",
            "SELECT * FROM tbl_user",
            "SELECT id,email FROM tbl_user LIMIT 10",
        ] {
            let a = analyze(sql);
            assert_eq!(a.risk, RiskLevel::Low);
            assert!(!a.requires_confirmation);
        }
    }
    #[test]
    fn backtick_identifiers() {
        for sql in [
            "SELECT * FROM `dataforge_benchmark`;",
            "SELECT `id`, `email` FROM `tbl_user` LIMIT 10",
            "SELECT * FROM `t` WHERE `id`=1",
            "SELECT * FROM `a``b`",
            "SELECT * FROM `a;b`; SELECT 1",
            "SELECT * FROM `WHERE`",
        ] {
            let a = analyze(sql);
            assert_eq!(a.risk, RiskLevel::Low, "{}", sql);
            assert!(!a.requires_confirmation);
        }
    }
    #[test]
    fn quoted_identifier_safety() {
        for sql in [
            "SELECT * FROM 't'",
            "SELECT * FROM \"t\"",
            "SELECT * FROM `t` FOR UPDATE",
            "SELECT * FROM `t` INTO OUTFILE 'x'",
            "SELECT `f`() FROM `t`",
            "SELECT * FROM `t`; DROP TABLE `t`",
            "SELECT * FROM `t` /*! LIMIT 1 */",
            "SELECT * FROM `unterminated",
        ] {
            assert!(analyze(sql).requires_confirmation, "{}", sql);
        }
    }
    #[test]
    fn filtered_reads() {
        for sql in [
            "SELECT * FROM benchmark_records WHERE id > 1000;",
            "SELECT * FROM t WHERE id=1",
            "SELECT id FROM t WHERE id>=1 LIMIT 10",
            "SELECT * FROM t WHERE id<>1",
            "SELECT * FROM t WHERE id!=1",
        ] {
            let a = analyze(sql);
            assert_eq!(a.risk, RiskLevel::Low, "{}", sql);
            assert!(!a.requires_confirmation);
        }
    }
    #[test]
    fn standalone_sleep() {
        for sql in ["SELECT SLEEP(30);", "select sleep(0.5)", "SELECT SLEEP(0)"] {
            let a = analyze(sql);
            assert_eq!(a.risk, RiskLevel::Low, "{}", sql);
            assert!(!a.requires_confirmation);
        }
    }
    #[test]
    fn sleep_does_not_bypass_guardian() {
        for sql in [
            "SELECT SLEEP(custom_function())",
            "SELECT db.SLEEP(30)",
            "SELECT SLEEP(30), custom_function()",
            "SELECT SLEEP(30) INTO @x",
            "SELECT SLEEP(30) /*! INTO OUTFILE 'x' */",
            "SELECT SLEEP(30); DROP TABLE t",
            "SELECT SLEEP(30) INTO OUTFILE 'x'",
        ] {
            let a = analyze(sql);
            assert_ne!(a.risk, RiskLevel::Low, "{}", sql);
            assert!(a.requires_confirmation);
        }
    }
    #[test]
    fn multiple_simple_reads() {
        for sql in [
            "SELECT * FROM benchmark_records LIMIT 1000; SELECT * FROM benchmark_records LIMIT 10000; SELECT * FROM benchmark_records LIMIT 100000;",
            "SELECT * FROM t; SELECT 1",
            "SELECT * FROM t WHERE id > 1000; SELECT SLEEP(1)",
        ] {
            let a = analyze(sql);
            assert_eq!(a.risk, RiskLevel::Low);
            assert!(!a.requires_confirmation, "{}", sql);
        }
    }
    #[test]
    fn multiple_reads_with_unsafe_statement() {
        for sql in [
            "SELECT 1; DROP TABLE t",
            "SELECT 1; SELECT f()",
            "SELECT 1; SELECT * FROM t FOR UPDATE",
            "SELECT 1; SHOW TABLES",
            "SELECT 1; SELECT 1 INTO OUTFILE 'x'",
        ] {
            assert!(analyze(sql).requires_confirmation, "{}", sql);
        }
    }
    #[test]
    fn uncertain_reads() {
        for sql in [
            "SELECT f() FROM t",
            "SELECT * FROM t FOR UPDATE",
            "SELECT @x:=1",
            "SELECT * FROM t WHERE id=f()",
            "SELECT * FROM t WHERE id=1 FOR UPDATE",
            "SELECT * FROM t WHERE id=1 OR f()",
            "SELECT * FROM t INTO OUTFILE 'x'",
            "SELECT * FROM t /*! LIMIT 1 */",
        ] {
            assert!(analyze(sql).requires_confirmation, "{}", sql);
        }
    }
    #[test]
    fn empty_rejected() {
        assert!(guardian_analyze(AnalysisInput { sql: " ".into() }).is_err());
    }
}

fn score(risk: RiskLevel) -> u8 {
    match risk {
        RiskLevel::Low => 15,
        RiskLevel::Moderate => 40,
        RiskLevel::High => 75,
        RiskLevel::Unknown => 85,
        RiskLevel::Critical => 100,
    }
}
pub mod impact;

#[cfg(test)]
mod aggregate_tests {
    use super::*;
    #[test]
    fn safe_aggregates() {
        for sql in [
            "SELECT COUNT(*) FROM benchmark_records",
            "SELECT COUNT(*) FROM `db`.`t`",
            "SELECT SUM(amount) FROM t",
            "SELECT AVG(amount) FROM t",
            "SELECT MIN(id) FROM t",
            "SELECT MAX(id) FROM t",
        ] {
            let a = analyze(sql);
            assert_eq!(a.risk, RiskLevel::Low, "{}", sql);
            assert!(!a.requires_confirmation);
        }
    }
    #[test]
    fn unsafe_aggregates() {
        for sql in [
            "SELECT COUNT(f()) FROM t",
            "SELECT COUNT(*) FROM t FOR UPDATE",
            "SELECT COUNT(*) FROM t INTO OUTFILE 'x'",
            "SELECT COUNT(*) FROM t; DROP TABLE t",
            "SELECT custom(id) FROM t",
        ] {
            assert!(analyze(sql).requires_confirmation, "{}", sql);
        }
    }
}

#[cfg(test)]
mod safe_function_tests {
    use super::*;
    #[test]
    fn storage_statistics() {
        let sql = "SELECT TABLE_SCHEMA AS database_name, TABLE_NAME AS table_name, ROUND(DATA_LENGTH / 1048576, 2) AS data_mib, ROUND(INDEX_LENGTH / 1048576, 2) AS index_mib, ROUND((DATA_LENGTH + INDEX_LENGTH) / 1048576, 2) AS total_mib, ROUND(DATA_LENGTH * 100.0 / NULLIF(DATA_LENGTH + INDEX_LENGTH, 0), 2) AS data_percentage FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'benchmark_records'";
        assert!(!analyze(sql).requires_confirmation);
    }
    #[test]
    fn safe_nested() {
        for sql in [
            "SELECT DATABASE()",
            "SELECT ROUND(AVG(amount), 2) FROM t",
            "SELECT COALESCE(NULLIF(id, 0), 1) FROM t",
        ] {
            assert!(!analyze(sql).requires_confirmation, "{}", sql);
        }
    }
    #[test]
    fn unsafe_nested() {
        for sql in [
            "SELECT ROUND(f(), 2)",
            "SELECT db.ROUND(1)",
            "SELECT `ROUND`(1)",
            "SELECT ROUND(GET_LOCK('x',1),2)",
            "SELECT ROUND(SLEEP(1),2)",
            "SELECT ROUND(1) INTO @x",
            "SELECT ROUND(1) FROM t FOR UPDATE",
            "SELECT ROUND(1) FROM t WHERE id=1 AND f()=1",
            "SELECT /*+ SET_VAR(sort_buffer_size=1000000) */ 1",
            "SELECT ROUND(1); DROP TABLE t",
            "SELECT ROUND(1) INTO OUTFILE 'x'",
        ] {
            assert!(analyze(sql).requires_confirmation, "{}", sql);
        }
    }
}

#[cfg(test)]
mod account_metadata_tests {
    use super::*;
    #[test]
    fn account_reads() {
        for sql in [
            "SELECT USER(), CURRENT_USER()",
            "SELECT User, Host FROM mysql.user ORDER BY User, Host",
            "SELECT CONVERT(User USING utf8mb4) AS username, CONVERT(Host USING utf8mb4) AS host FROM mysql.user ORDER BY User, Host",
            "SELECT CAST(User AS CHAR CHARACTER SET utf8mb4) AS User FROM mysql.user",
        ] {
            assert_eq!(analyze(sql).risk, RiskLevel::Low, "{}", sql);
        }
    }
    #[test]
    fn unsafe_reads_still_require_confirmation() {
        for sql in [
            "SELECT CONVERT(custom() USING utf8mb4)",
            "SELECT CAST(custom() AS CHAR)",
            "SELECT USER() INTO OUTFILE 'x'",
            "SELECT USER() FROM t ORDER BY custom()",
            "SELECT USER() FROM t FOR UPDATE",
        ] {
            assert!(analyze(sql).requires_confirmation, "{}", sql);
        }
    }
}
