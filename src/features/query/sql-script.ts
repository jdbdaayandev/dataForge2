export type ScriptStatement = { sql: string; line: number };
/** Conservative splitter matching the current backend's single-statement contract. */
export function splitSqlScript(text: string): ScriptStatement[] {
    if (text.length > 1024 * 1024 || text.includes('\0')) throw new Error('Invalid or oversized SQL script.');
    const result: ScriptStatement[] = [];
    let start = 0, line = 1, startLine = 1, quote = '', comment = '';
    const push = (end: number) => {
        const raw = text.slice(start, end);
        if (raw.trim()) result.push({sql: raw.trim(), line: startLine + (raw.match(/^\s*/)?.[0].match(/\n/g)?.length ?? 0)});
    };
    for (let i = 0; i < text.length; i++) {
        const c = text[i], n = text[i+1];
        if (c === '\n') line++;
        if (comment) {
            if (c === ';') throw new Error('Semicolons inside comments are not supported yet.');
            if (comment === 'line' && c === '\n') comment = '';
            else if (comment === 'block' && c === '*' && n === '/') { comment = ''; i++; }
            continue;
        }
        if (quote) {
            if (c === ';') throw new Error('Semicolons inside quoted values are not supported yet.');
            if (c === '\\') throw new Error('Backslash escapes require SQL mode awareness and are not supported in scripts yet.');
            if (c === quote) { if (n === quote) i++; else quote = ''; }
            continue;
        }
        if (c === "'" || c === '"' || c === '`') quote = c;
        else if (c === '/' && n === '*') { if (text[i+2] === '!') throw new Error('Executable comments are not supported in scripts.'); comment = 'block'; i++; }
        else if (c === '#' || (c === '-' && n === '-' && /\s/.test(text[i+2] ?? ' '))) comment = 'line';
        else if (c === ';') { push(i); start = i+1; startLine = line; }
    }
    if (quote || comment === 'block') throw new Error('Unterminated SQL quote or comment.');
    push(text.length);
    if (result.length > 10) throw new Error('Run at most 10 statements per script.');
    if (result.length > 1 && result.some(s => !/^(SELECT|SHOW|EXPLAIN|DESCRIBE|DESC|INSERT|UPDATE|DELETE|CREATE\s+(?:TABLE|DATABASE|SCHEMA)|ALTER\s+TABLE|DROP\s+TABLE|TRUNCATE\s+TABLE)\b/i.test(s.sql))) throw new Error('Scripts support independent queries, database creation and table operations only; transactions, session commands and routines are not supported.');
    return result;
}
