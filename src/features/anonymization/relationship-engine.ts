import type {MaskColumn,MaskValue} from './masking-engine';
import {compilePseudonymization,type PseudonymRule} from './pseudonym-engine';
export interface RelationshipTable {id:string;columns:readonly MaskColumn[]}
export interface ColumnRef {table:string;column:string}
export interface Relationship {parent:ColumnRef;child:ColumnRef}
/** Explicit text equality relationships only; never overrides protected metadata. */
export async function compileRelationshipPlan(tables:readonly RelationshipTable[],links:readonly Relationship[],selected:readonly ColumnRef[],secret:Uint8Array){
 if(!tables.length||tables.length>1000||links.length>10000||!selected.length)throw Error('Invalid relationship plan.');
 const schemas=new Map<string,MaskColumn[]>(), nodes=new Map<string,ColumnRef>(), parents=new Map<string,string>();
 const id=(r:ColumnRef)=>JSON.stringify([r.table,r.column]);
 for(const t of tables){if(!t.id.trim()||schemas.has(t.id.toLowerCase())||!t.columns.length||t.columns.length>4096)throw Error('Invalid table metadata.');schemas.set(t.id.toLowerCase(),t.columns.map(c=>({...c})));const names=new Set<string>();for(const c of t.columns){if(!c.name.trim()||names.has(c.name.toLowerCase()))throw Error('Ambiguous column.');names.add(c.name.toLowerCase());const r={table:t.id,column:c.name};nodes.set(id(r),r);parents.set(id(r),id(r));}}
 const find=(k:string):string=>{if(!parents.has(k))throw Error('Unknown relationship column.');let root=k;while(parents.get(root)!==root)root=parents.get(root)!;while(k!==root){const next=parents.get(k)!;parents.set(k,root);k=next;}return root;};
 for(const l of links){const a=find(id(l.parent)),b=find(id(l.child));if(a!==b)parents.set(b,a);}
 const active=new Set(selected.map(r=>find(id(r))));const groups=new Map<string,string[]>();for(const k of nodes.keys()){const root=find(k);if(active.has(root)){const g=groups.get(root)??[];g.push(k);groups.set(root,g);}}
 const rules=new Map<string,PseudonymRule[]>();
 for(const members of groups.values()){members.sort();const scope='relationship:'+members[0];if(scope.length>256)throw Error('Relationship scope too long.');for(const k of members){const r=nodes.get(k)!;const list=rules.get(r.table)??[];list.push({column:r.column,scope,kind:'token'});rules.set(r.table,list);}}
 const compiled=new Map<string,(row:readonly MaskValue[])=>Promise<MaskValue[]>>();
 for(const [table,list] of rules)compiled.set(table,await compilePseudonymization(schemas.get(table.toLowerCase())!,list,secret));
 return {affectedTables:Object.freeze([...compiled.keys()]),affectedColumns:[...rules.values()].reduce((n,r)=>n+r.length,0),async transform(table:string,row:readonly MaskValue[]){const fn=compiled.get(table);if(!fn)throw Error('Table not in relationship plan.');return fn(row);}};
}
