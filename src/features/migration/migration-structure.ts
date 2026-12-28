import type {MigrationPlan} from './migration-plan';
import {validateEndpoints} from './migration-plan';
import type {SchemaDefinition} from './migration-compatibility';
export interface StructureStep {table:string; status:'ready'|'skip'|'review'; sql:string|null; reason:string}
function quote(name:string){if(!name||/[\x00-\x1f\x7f]/.test(name))throw Error('Invalid identifier');return '`'+name.replace(/`/g,'``')+'`';}
/** Preview only: never executes SQL or replaces existing objects. */
export function planStructure(plan:MigrationPlan, definitions:readonly SchemaDefinition[]):StructureStep[]{
 validateEndpoints(plan.source,plan.target);
 if(plan.mode==='data')return [];
 return plan.tables.map(table=>{
 const review=(reason:string):StructureStep=>({table,status:'review',sql:null,reason});
 const matches=definitions.filter(d=>d.table===table);const d=matches[0];
 if(matches.length!==1||!d?.sourceDdl)return review('Missing or ambiguous source definition.');
 if(d.targetDdl!==null)return {table,status:'skip',sql:null,reason:'Destination exists; never replace it.'};
 if(d.status!=='Source only')return review('Destination absence not confirmed.');
 const ddl=d.sourceDdl.trim();
 const header=/^CREATE TABLE\s+(`(?:``|[^`])+`)\s*(?=\()/i.exec(ddl);
 if(!header||header[1].slice(1,-1).replace(/``/g,'`')!==table)return review('Unexpected CREATE TABLE header.');
 const body=ddl.slice(header[0].length);
 // Conservative screening: reject even ambiguous matches inside literals.
 if(/[;\\]|\/\*|--|#|\b(?:REFERENCES|FOREIGN\s+KEY|TABLESPACE|DIRECTORY|CONNECTION|UNION|SELECT|PARTITION|LIKE)\b/i.test(body))return review('Foreign keys, special options or ambiguous SQL require manual review.');
 if(!/^\([\s\S]+\)/.test(body))return review('Unexpected table definition.');
 return {table,status:'ready',sql:`CREATE TABLE ${quote(plan.target.database)}.${quote(table)} ${body};`,reason:'Review destination server and table options before manual execution.'};
 });
}
