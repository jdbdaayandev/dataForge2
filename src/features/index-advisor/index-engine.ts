export interface IndexPart { column: string; direction: 'ASC' | 'DESC'; prefixLength: number | null }
export interface IndexDefinition { name: string; unique: boolean; primary: boolean; visible: boolean; type: string; parts: readonly IndexPart[] }
export interface IndexCandidate { columns: readonly string[]; reason: string }
export interface IndexFinding { kind: 'duplicate' | 'redundant-prefix' | 'missing-candidate'; index?: string; coveredBy?: string; columns: readonly string[]; message: string }
const normalize = (s: string) => s.toLowerCase();
const equalPart = (a: IndexPart, b: IndexPart) => normalize(a.column) === normalize(b.column) && a.direction === b.direction && a.prefixLength === b.prefixLength;
const covers = (a: IndexDefinition, b: IndexDefinition) => a.parts.length >= b.parts.length && b.parts.every((p,i) => equalPart(p,a.parts[i]));
const eligible = (i: IndexDefinition) => i.visible && i.type.toUpperCase() === 'BTREE' && i.parts.length > 0 && i.parts.every(p => p.column.length > 0 && (p.direction === 'ASC' || p.direction === 'DESC') && (p.prefixLength === null || (Number.isSafeInteger(p.prefixLength) && p.prefixLength > 0)));
/** Single-table metadata only. Findings are review suggestions, never DROP/CREATE instructions. */
export function analyzeIndexes(indexes: readonly IndexDefinition[], candidates: readonly IndexCandidate[] = []): IndexFinding[] {
  if (indexes.length > 256 || candidates.length > 256 || indexes.some(i => i.parts.length > 32)) throw new Error('Index analysis input exceeds limits');
  const names = new Set<string>();
  for (const i of indexes) { const n = normalize(i.name); if (!n || names.has(n)) throw new Error('Invalid or duplicate index name'); names.add(n); }
  const valid = indexes.filter(eligible).sort((a,b) => Number(b.primary)-Number(a.primary) || Number(b.unique)-Number(a.unique) || a.name.localeCompare(b.name));
  const findings: IndexFinding[] = [];
  for (const [pos,i] of valid.entries()) {
    if (i.primary || i.unique) continue;
    const duplicate = valid.slice(0,pos).find(j => j.parts.length === i.parts.length && covers(j,i));
    const longer = valid.find(j => j.parts.length > i.parts.length && covers(j,i));
    const other = duplicate ?? longer;
    if (other) findings.push({kind: duplicate ? 'duplicate' : 'redundant-prefix', index:i.name, coveredBy:other.name, columns:i.parts.map(p=>p.column), message:'Review overlapping indexes. Check foreign keys, query plans, index hints and workload before changing anything.'});
  }
  const seen = new Set<string>();
  for (const c of candidates) {
    if (!c.columns.length || c.columns.length > 32 || c.columns.some(x=>!x.trim()) || new Set(c.columns.map(normalize)).size !== c.columns.length) throw new Error('Invalid candidate columns');
    const key = JSON.stringify(c.columns.map(normalize)); if (seen.has(key)) continue; seen.add(key);
    if (!valid.some(i => c.columns.every((col,p) => i.parts[p] && normalize(i.parts[p].column) === normalize(col) && i.parts[p].prefixLength === null))) findings.push({kind:'missing-candidate',columns:[...c.columns],message:'Review candidate against actual query plans, selectivity and write overhead. '+c.reason});
  }
  return findings;
}
