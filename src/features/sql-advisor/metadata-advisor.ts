import { analyzeSql, type SqlAnalysis } from './sql-advisor';

export interface AdvisorTable {
  name: string;
  columns: readonly string[];
  indexes: readonly { name: string; columns: readonly string[]; visible: boolean; kind: 'BTREE' | 'OTHER' }[];
}
export interface MetadataAnalysis extends SqlAnalysis {
  metadataApplied: boolean;
}
// Deliberately narrow grammar: one unqualified table, one equality predicate,
// optional LIMIT. Complex statements retain the text-only advice.
const simple = /^\s*SELECT\s+(?:\*|[a-zA-Z_][\w$]*(?:\s*,\s*[a-zA-Z_][\w$]*)*)\s+FROM\s+([a-zA-Z_][\w$]*)\s+WHERE\s+([a-zA-Z_][\w$]*)\s*=\s*(?:[+-]?\d+(?:\.\d+)?|'(?:[^'\\]|'')*'|\?)\s*(?:LIMIT\s+\d+\s*)?;?\s*$/i;
export function analyzeWithMetadata(sql: string, table: AdvisorTable): MetadataAnalysis {
  const base = analyzeSql(sql);
  const fallback = { ...base, metadataApplied: false };
  if (!base.supported || !table || typeof table.name !== 'string' || !Array.isArray(table.columns) || !Array.isArray(table.indexes) || table.columns.length > 4096 || table.indexes.length > 4096 || !table.columns.every(c => typeof c === 'string' && c.length > 0 && c.length <= 64) || !table.indexes.every(i => i && typeof i.name === 'string' && Array.isArray(i.columns) && i.columns.length <= 64 && i.columns.every((c: unknown) => typeof c === 'string'))) return fallback;
  const match = simple.exec(sql);
  if (!match || match[1] !== table.name) return fallback;
  const fold = (s: string) => s.toLowerCase();
  const columns = new Set(table.columns.map(fold));
  if (columns.size !== table.columns.length || !columns.has(fold(match[2]))) return fallback;
  if (table.indexes.some(i => !i.columns.length || i.columns.some((c: string) => !columns.has(fold(c))) || typeof i.visible !== 'boolean' || !['BTREE','OTHER'].includes(i.kind))) return fallback;
  const projection = /^\s*SELECT\s+(.+?)\s+FROM\s+/is.exec(sql)?.[1];
  if (!projection || (projection !== '*' && projection.split(',').some(c => !columns.has(fold(c.trim()))))) return fallback;
  const column = fold(match[2]);
  const usable = table.indexes.some(i => i.visible && i.kind === 'BTREE' && fold(i.columns[0]) === column);
  // Other index types may be useful too; avoid suggesting a duplicate.
  const other = table.indexes.some(i => i.visible && i.kind === 'OTHER' && i.columns.some((c: string) => fold(c) === column));
  if (usable || other) return { ...base, metadataApplied: true };
  const where = /\bWHERE\s+/i.exec(sql)!;
  return { ...base, metadataApplied: true, findings: [...base.findings, {
    code: 'index-candidate', severity: 'info', offset: where.index + where[0].length,
    message: 'No visible leading B-tree index was found for this equality filter in supplied metadata. Review EXPLAIN, selectivity and write overhead before considering an index.'
  }] };
}
