import { splitSqlScript } from '../query/sql-script';
export type RecoveryPlan = { database: string; tables: string[] | null; note: string };
const ident = '(?:`[A-Za-z0-9_$]+`|[A-Za-z0-9_$]+)';
const target = `(${ident})(?:\\s*\\.\\s*(${ident}))?`;
const clean = (s: string) => s.replace(/^`|`$/g, '');
/** Direct targets only. Complex statements fall back to a disclosed database scope. */
export function planRecovery(sql: string, database: string | null): RecoveryPlan | null {
    const fallback = (): RecoveryPlan | null => database ? { database, tables: null, note: 'Targets uncertain. Back up visible tables and schema objects in the selected database only.' } : null;
    let statements;
    try { statements = splitSqlScript(sql); } catch { return fallback(); }
    let db: string | null = null;
    const tables = new Set<string>();
    for (const {sql: statement} of statements) {
        if (/^(SELECT|SHOW|DESC|DESCRIBE|EXPLAIN)\b/i.test(statement)) { if (statements.length > 1) return fallback(); return fallback(); }
        if (/\/\*|--|#|\\/.test(statement)) return fallback();
        const dropDb = statement.match(new RegExp(`^DROP\\s+(?:DATABASE|SCHEMA)\\s+(?:IF\\s+EXISTS\\s+)?(${ident})\\s*$`, 'i'));
        if (dropDb && statements.length === 1) return {database:clean(dropDb[1]),tables:null,note:'Back up visible tables and schema objects in the target database.'};
        const patterns = [
            `^UPDATE\\s+${target}\\s+SET\\s+`,
            `^DELETE\\s+FROM\\s+${target}(?:\\s+WHERE\\s+|\\s*$)`,
            `^INSERT\\s+INTO\\s+${target}(?:\\s*\\(|\\s+VALUES\\b|\\s+SET\\b)`,
            `^TRUNCATE\\s+(?:TABLE\\s+)?${target}\\s*$`,
            `^DROP\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?${target}\\s*$`,
            `^ALTER\\s+TABLE\\s+${target}\\s+`
        ];
        const match = patterns.map(p => statement.match(new RegExp(p,'i'))).find(Boolean);
        if (!match || /\b(JOIN|USING|RENAME|CALL)\b/i.test(statement)) return fallback();
        const schema = match[2] ? clean(match[1]) : database;
        if (!schema || (db !== null && db !== schema)) return fallback();
        db = schema;
        tables.add(clean(match[2] ?? match[1]));
    }
    return db && tables.size ? {database:db,tables:[...tables],note:'Back up structure and data of direct target tables. Triggers, cascades and other indirect effects are not covered.'} : fallback();
}
