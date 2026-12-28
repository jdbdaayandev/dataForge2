import type { MigrationPlan } from './migration-plan';
export interface SchemaDefinition {table:string;status:string;sourceDdl:string|null;targetDdl:string|null}
export interface CompatibilityRow {table:string;status:'matching'|'review'|'missing'|'blocked';reason:string}
export function analyzeCompatibility(plan:MigrationPlan, definitions:readonly SchemaDefinition[]):CompatibilityRow[]{
 return plan.tables.map(table=>{
  const matches=definitions.filter(d=>d.table===table);
  const d=matches[0];
  if(matches.length!==1||!d?.sourceDdl)return {table,status:'blocked',reason:'Source definition missing or ambiguous; refresh inventory.'};
  if(d.status==='Source only'&&d.targetDdl===null)return {table,status:plan.mode==='data'?'blocked':'missing',reason:'Destination table must be created and validated before data transfer.'};
  if(!d.targetDdl)return {table,status:'blocked',reason:'Destination definition unavailable.'};
  if(d.status==='Identical'&&d.sourceDdl===d.targetDdl)return {table,status:'matching',reason:'DDL matches; server capabilities, permissions and data still require verification.'};
  return {table,status:'review',reason:'DDL differs; review columns, indexes, constraints and table options before migration.'};
 });
}
