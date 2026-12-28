export type DependencyRow = { database: string; name: string; kind: string; relation: string };
export type DependencyReport = { rows: DependencyRow[]; warnings: string[] };
export function filterDependencies(rows: DependencyRow[], search = '', relation = ''): DependencyRow[] {
 const seen = new Set<string>();
 const term = search.trim().toLowerCase();
 return rows.filter(row => {
  const key = JSON.stringify([row.database,row.name,row.kind,row.relation]);
  if (seen.has(key)) return false;
  seen.add(key);
  return (!relation || row.relation === relation) && (!term || [row.database,row.name,row.kind,row.relation].some(v=>v.toLowerCase().includes(term)));
 });
}
export function dependencyReportText(report: DependencyReport): string {
 return JSON.stringify({scope:'Visible direct metadata only; not a safety guarantee',rows:filterDependencies(report.rows),warnings:report.warnings},null,2);
}
