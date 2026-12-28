export interface ColumnShape { readonly name: string; readonly type: string; readonly nullable: boolean; readonly ordinal: number }
export interface TableShape { readonly name: string; readonly columns: readonly ColumnShape[] }
export interface SchemaSnapshot { readonly connectionId: string; readonly database: string; readonly capturedAt: number; readonly complete: boolean; readonly tables: readonly TableShape[] }
export type ChangeKind = 'table-added' | 'table-removed' | 'column-added' | 'column-removed' | 'column-modified';
export interface SchemaChange { readonly kind: ChangeKind; readonly table: string; readonly column?: string; readonly before?: ColumnShape; readonly after?: ColumnShape }
export interface ChangeRecord { readonly connectionId: string; readonly database: string; readonly from: number; readonly to: number; readonly changes: readonly SchemaChange[] }
function name(value: string): boolean { return typeof value === 'string' && value.length > 0 && value.length <= 256 && !value.includes('\0'); }
function validate(s: SchemaSnapshot): void {
  if (!s || s.complete !== true || !name(s.connectionId) || !name(s.database) || !Number.isSafeInteger(s.capturedAt) || s.capturedAt < 0 || !Array.isArray(s.tables) || s.tables.length > 2000) throw new Error('Invalid or incomplete snapshot');
  const tables = new Set<string>(); let total = 0;
  for (const t of s.tables) {
    if (!t || !name(t.name) || tables.has(t.name) || !Array.isArray(t.columns) || !t.columns.length || (total += t.columns.length) > 20000) throw new Error('Invalid table metadata');
    tables.add(t.name); const columns = new Set<string>(); const ordinals = new Set<number>();
    for (const c of t.columns) {
      if (!c || !name(c.name) || columns.has(c.name.toLowerCase()) || typeof c.type !== 'string' || !c.type.length || c.type.length > 4096 || typeof c.nullable !== 'boolean' || !Number.isSafeInteger(c.ordinal) || c.ordinal < 1 || c.ordinal > t.columns.length || ordinals.has(c.ordinal)) throw new Error('Invalid column metadata');
      columns.add(c.name.toLowerCase()); ordinals.add(c.ordinal);
    }
  }
}
function copy(c: ColumnShape): ColumnShape { return Object.freeze({name:c.name,type:c.type,nullable:c.nullable,ordinal:c.ordinal}); }
export function compareSnapshots(before: SchemaSnapshot, after: SchemaSnapshot): ChangeRecord {
  validate(before); validate(after);
  if (before.connectionId !== after.connectionId || before.database !== after.database || before.capturedAt >= after.capturedAt) throw new Error('Snapshot scope or chronology mismatch');
  const old = new Map(before.tables.map(t => [t.name,t])); const next = new Map(after.tables.map(t => [t.name,t])); const changes: SchemaChange[] = [];
  for (const [table,t] of old) {
    const n = next.get(table);
    if (!n) { changes.push({kind:'table-removed',table}); continue; }
    const a = new Map(t.columns.map(c=>[c.name,c])); const b = new Map(n.columns.map(c=>[c.name,c]));
    for (const [column,c] of a) { const d = b.get(column); if (!d) changes.push({kind:'column-removed',table,column,before:copy(c)}); else if (c.type!==d.type || c.nullable!==d.nullable || c.ordinal!==d.ordinal) changes.push({kind:'column-modified',table,column,before:copy(c),after:copy(d)}); }
    for (const [column,c] of b) if (!a.has(column)) changes.push({kind:'column-added',table,column,after:copy(c)});
  }
  for (const table of next.keys()) if (!old.has(table)) changes.push({kind:'table-added',table});
  return Object.freeze({connectionId:before.connectionId,database:before.database,from:before.capturedAt,to:after.capturedAt,changes:Object.freeze(changes.map(c=>Object.freeze(c)))});
}
