import { languages, type IDisposable } from 'monaco-editor';
import { database } from '../../services/database';
import { executeQuery } from './query.service';

const keywords = 'SELECT FROM WHERE JOIN LEFT RIGHT INNER OUTER ON AS GROUP BY ORDER HAVING LIMIT OFFSET DISTINCT INSERT INTO VALUES UPDATE SET DELETE CREATE ALTER DROP TABLE VIEW INDEX SHOW DESCRIBE EXPLAIN UNION ALL AND OR NOT NULL IS IN BETWEEN LIKE EXISTS CASE WHEN THEN ELSE END ASC DESC'.split(' ');
const functions = 'COUNT SUM AVG MIN MAX COALESCE CONCAT NOW DATE_FORMAT IFNULL ROUND LENGTH LOWER UPPER'.split(' ');
const quote = (s: string) => '`' + s.replace(/`/g, '``') + '`';
// Conservative union of common MySQL and MariaDB reserved words.
// Keep SQL used internally fully quoted, regardless of completion formatting.
const reserved = new Set([...keywords, ...functions, ...(`ACCESSIBLE ADD ADMIN AFTER AGAINST AGGREGATE ALGORITHM ANALYZE ANY ARRAY ASENSITIVE AT BEFORE BIGINT BINARY BLOB BOTH CALL CASCADE CHANGE CHAR CHARACTER CHECK COLLATE COLLATION COLUMN CONDITION CONNECTION CONSTRAINT CONTINUE CONVERT CROSS CUBE CUME_DIST CURRENT_DATE CURRENT_ROLE CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER CURSOR DATABASE DATABASES DAY_HOUR DAY_MICROSECOND DAY_MINUTE DAY_SECOND DEC DECIMAL DECLARE DEFAULT DELAYED DENSE_RANK DETERMINISTIC DIV DOUBLE DUAL EACH ELSEIF EMPTY ENCLOSED ESCAPED EXCEPT EXIT FALSE FETCH FIRST_VALUE FLOAT FLOAT4 FLOAT8 FOR FORCE FOREIGN FULLTEXT FUNCTION GENERATED GET GRANT GROUPING GROUPS HIGH_PRIORITY HOUR_MICROSECOND HOUR_MINUTE HOUR_SECOND IF IGNORE INOUT INSENSITIVE INT INT1 INT2 INT3 INT4 INT8 INTEGER INTERSECT INTERVAL IO_AFTER_GTIDS IO_BEFORE_GTIDS ITERATE JSON_TABLE KEY KEYS KILL LAG LAST_VALUE LATERAL LEAD LEADING LEAVE LINEAR LINES LOAD LOCALTIME LOCALTIMESTAMP LOCK LONG LONGBLOB LONGTEXT LOOP LOW_PRIORITY MASTER_BIND MASTER_SSL_VERIFY_SERVER_CERT MATCH MAXVALUE MEDIUMBLOB MEDIUMINT MEDIUMTEXT MIDDLEINT MINUTE_MICROSECOND MINUTE_SECOND MOD MODIFIES NATURAL NO_WRITE_TO_BINLOG NTH_VALUE NTILE NUMERIC OF OPTIMIZE OPTIMIZER_COSTS OPTION OPTIONALLY OUT OUTFILE OVER PAGE_CHECKSUM PARSE_VCOL_EXPR PARTITION PERCENT_RANK PRECISION PRIMARY PROCEDURE PURGE RANGE RANK READ READS READ_WRITE REAL RECURSIVE REFERENCES REGEXP RELEASE RENAME REPEAT REPLACE REQUIRE RESIGNAL RESTRICT RETURN RETURNING REVOKE RLIKE ROW ROWS ROW_NUMBER SCHEMA SCHEMAS SECOND_MICROSECOND SENSITIVE SEPARATOR SIGNAL SMALLINT SPATIAL SPECIFIC SQL SQLEXCEPTION SQLSTATE SQLWARNING SQL_BIG_RESULT SQL_CALC_FOUND_ROWS SQL_SMALL_RESULT SSL STARTING STORED STRAIGHT_JOIN SYSTEM SYSTEM_TIME TERMINATED TINYBLOB TINYINT TINYTEXT TO TRAILING TRIGGER TRUE UNDO UNIQUE UNLOCK UNSIGNED USAGE USE USER_RESOURCES UTC_DATE UTC_TIME UTC_TIMESTAMP VARBINARY VARCHAR VARCHARACTER VARYING VECTOR VIRTUAL WHENEVER WHILE WINDOW WITH WRITE XOR YEAR_MONTH ZEROFILL BODY ELSIF EXCEPTION GOTO HISTORY PACKAGE PERIOD RAISE RECORD REF ROWTYPE SEQUENCE SYSDATE TYPE WITHOUT`).split(' ')]);
const completionIdentifier = (s: string) =>
    /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && !reserved.has(s.toUpperCase()) ? s : quote(s);
type Context = { connectionId: string | null; schema: string | null; connected: boolean };
export function registerSqlCompletion(uri: string, context: Context): IDisposable {
    let disposed = false;
    const cache = new Map<string, { expires: number; promise: Promise<string[]> }>();
    const TTL_MS = 30000;
    const MAX_ENTRIES = 64;
    function prune(now: number) {
        for (const [key, entry] of cache) {
            if (entry.expires <= now) cache.delete(key);
        }
    }
    function load(key: string, fetch: () => Promise<string[]>): Promise<string[]> {
        if (disposed) return Promise.resolve([]);
        const now = Date.now();
        prune(now);
        const old = cache.get(key);
        if (old) {
            cache.delete(key);
            cache.set(key, old);
            return old.promise;
        }
        const promise: Promise<string[]> = Promise.resolve().then(fetch).catch(() => {
            if (cache.get(key)?.promise === promise) cache.delete(key);
            return [];
        });
        cache.set(key, { expires: now + TTL_MS, promise });
        while (cache.size > MAX_ENTRIES) {
            const oldest = cache.keys().next();
            if (oldest.done) break;
            cache.delete(oldest.value);
        }
        return promise;
    }
    const cleanupTimer = setInterval(() => prune(Date.now()), TTL_MS);
    const provider = languages.registerCompletionItemProvider('sql', {
        // Spaces must not open the suggestion widget. Ctrl+Space remains available.
        triggerCharacters: ['.'],
        async provideCompletionItems(model, position, _ctx, token) {
            if (model.uri.toString() !== uri || disposed) return { suggestions: [] };
            const word = model.getWordUntilPosition(position);
            const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
            const suggestions: languages.CompletionItem[] = [];
            const add = (names: string[], kind: languages.CompletionItemKind, detail: string, identifier = false) => {
                for (const label of [...new Set(names)]) suggestions.push({ label, kind, detail, insertText: identifier ? completionIdentifier(label) : label, range });
            };
            add(keywords, languages.CompletionItemKind.Keyword, 'SQL keyword');
            add(functions, languages.CompletionItemKind.Function, 'SQL function');
            const { connectionId, schema, connected } = context;
            if (!connected || !connectionId) return { suggestions };
            const before = model.getValueInRange({startLineNumber:1,startColumn:1,endLineNumber:position.lineNumber,endColumn:position.column});
            const schemas = await load('schemas', async () => (await database.mysqlSchemas(connectionId)).map(s => s.name));
            if (token.isCancellationRequested || disposed) return { suggestions: [] };
            add(schemas, languages.CompletionItemKind.Module, 'Database', true);
            if (schema) {
                const tables = await load('tables', async () => (await Promise.all([database.mysqlTables(connectionId,schema),database.mysqlViews(connectionId,schema)])).flat());
                if (token.isCancellationRequested || disposed) return { suggestions: [] };
                add(tables, languages.CompletionItemKind.Class, 'Table or view', true);
                // Only resolve simple, unqualified FROM/JOIN references verified against metadata.
                const refs = [...before.matchAll(/\b(?:FROM|JOIN)\s+(`(?:``|[^`])+`|[\w$]+)(?![\w$.])(?:\s+(?:AS\s+)?([\w$]+))?/gi)];
                const qualifier = before.slice(0, before.length - word.word.length).match(/([\w$]+)\.$/)?.[1];
                const names = refs.filter(r => !qualifier || r[1] === qualifier || r[2] === qualifier).map(r => r[1].replace(/^`|`$/g,'').replace(/``/g,'`')).filter(n => tables.includes(n));
                const columns = await Promise.all([...new Set(names)].slice(0, 4).map(table => load('columns:'+table, async () => {
                    const result = await executeQuery({ connectionId, database: schema, sql: `SHOW FULL COLUMNS FROM ${quote(table)}`, timeoutSeconds: 15 });
                    return result.rows.flatMap(row => row[0]?.kind === 'text' ? [row[0].value] : []);
                })));
                if (token.isCancellationRequested || disposed) return { suggestions: [] };
                add(columns.flat(), languages.CompletionItemKind.Field, 'Column', true);
            }
            return { suggestions };
        },
    });
    return { dispose() { if (disposed) return; disposed = true; clearInterval(cleanupTimer); cache.clear(); provider.dispose(); } };
}
