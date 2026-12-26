import { languages, type IDisposable } from 'monaco-editor';
import { database } from '../../services/database';
import { executeQuery } from './query.service';

const keywords = 'SELECT FROM WHERE JOIN LEFT RIGHT INNER OUTER ON AS GROUP BY ORDER HAVING LIMIT OFFSET DISTINCT INSERT INTO VALUES UPDATE SET DELETE CREATE ALTER DROP TABLE VIEW INDEX SHOW DESCRIBE EXPLAIN UNION ALL AND OR NOT NULL IS IN BETWEEN LIKE EXISTS CASE WHEN THEN ELSE END ASC DESC'.split(' ');
const functions = 'COUNT SUM AVG MIN MAX COALESCE CONCAT NOW DATE_FORMAT IFNULL ROUND LENGTH LOWER UPPER'.split(' ');
const quote = (s: string) => '`' + s.replace(/`/g, '``') + '`';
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
                for (const label of [...new Set(names)]) suggestions.push({ label, kind, detail, insertText: identifier ? quote(label) : label, range });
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
