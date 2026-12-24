export type QueryDiagnostic = { message: string; number?: number; sqlState?: string; kind: string; hint?: string; line?: number };
const hints: Record<number,string> = {
  1044: 'Check privileges for the selected database.',
  1045: 'Check credentials and account host permissions.',
  1046: 'Select a database or qualify the table name.',
  1049: 'Verify the database name and refresh the explorer.',
  1054: 'Check column names, aliases and table definitions.',
  1062: 'Check unique constraints and existing values.',
  1064: 'Check SQL syntax near the reported location and server version compatibility.',
  1142: 'Ask your database administrator to verify statement privileges.',
  1146: 'Verify the table name, database and letter case.',
  1205: 'Check blocking transactions before retrying.',
  1213: 'Review conflicting transactions before retrying.',
  1451: 'Check dependent rows and foreign key constraints.',
  1452: 'Verify that the referenced parent row exists.',
};
export function parseQueryError(error: unknown): QueryDiagnostic {
  const raw = typeof error === 'string' ? error : error instanceof Error ? error.message : 'Query execution failed.';
  let d: QueryDiagnostic = {kind:'unknown',message:raw};
  try {
    const v = JSON.parse(raw);
    if (v && typeof v.message === 'string' && typeof v.kind === 'string') {
      d = {kind:v.kind,message:v.message,number:Number.isInteger(v.number)?v.number:undefined,sqlState:typeof v.sqlState==='string'?v.sqlState:undefined};
    }
  } catch { /* Older backend returns plain text. */ }
  if (!d.sqlState) d.sqlState = /^SQLSTATE ([A-Z0-9]{5}):/.exec(raw)?.[1];
  d.hint = d.number !== undefined ? hints[d.number] : d.kind === 'connection' ? 'Check the connection status and reconnect if necessary. Do not blindly retry writes.' : undefined;
  if (d.number === 1064 || d.sqlState === '42000' && /syntax/i.test(d.message)) {
    const line = Number(/\bat line (\d+)\s*\.?\s*$/i.exec(d.message)?.[1]);
    if (Number.isSafeInteger(line) && line > 0) d.line = line;
  }
  return d;
}
