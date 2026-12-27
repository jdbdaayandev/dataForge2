import {validateReferencePlan,validatedRows} from './reference-validation';
import type {Cell,Config} from './generator';
import {references,type Reference,type QueryResult} from './foreign-keys';
import {suggestRelationships} from './logical-relationships';
import type {Metadata} from './table-mapping';
export type Dependency={child:string;parent:string;column:string;logical:boolean};
const ident=(s:string)=>{if(!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s))throw Error('Unsupported reference identifier');return '`'+s+'`';};
export function dependencies(meta:Metadata,refs:Reference[],schema:string):Dependency[]{
 const out:Dependency[]=[];
 for(const child of refs){if(child.schema!==schema)continue;
 const actual=references(meta,child.table);
 const candidates=[...actual,...suggestRelationships(meta,child.table,schema)];
 for(const parent of refs){if(parent===child)continue;
 const matches=candidates.filter(r=>r.schema===parent.schema&&r.table===parent.table&&r.key===parent.key);
 if(matches.length>1)throw Error('Ambiguous dependency between '+child.column+' and '+parent.column);
 if(matches.length===1)out.push({child:child.column,parent:parent.column,column:matches[0].column,logical:!actual.includes(matches[0])});
 }}return out;
}
export async function loadDependentReferences(meta:Metadata,c:Config,edges:Dependency[],query:(sql:string)=>Promise<QueryResult>,cancelled:()=>boolean){
 const refs=references(meta,c.table);validateReferencePlan(c,refs,edges);const pools:{indices:number[];values:string[][]}[]=[];const remaining=new Set(refs.map(r=>r.column));
 while(remaining.size){const group=new Set<string>([remaining.values().next().value!]);let changed=true;while(changed){changed=false;for(const e of edges)if(group.has(e.child)||group.has(e.parent)){for(const n of [e.child,e.parent])if(!group.has(n)){group.add(n);changed=true;}}}
 const members=refs.filter(r=>group.has(r.column));for(const n of group)remaining.delete(n);
 const aliases=new Map(members.map((r,i)=>[r.column,'r'+i]));const col=(n:string,k:string)=>{const a=aliases.get(n);if(!a)throw Error('Unknown dependency');return a+'.'+ident(k);};
 const keys=members.map(r=>col(r.column,r.key));const conditions=keys.map(k=>k+' IS NOT NULL');
 for(const e of edges.filter(e=>group.has(e.child))){const p=members.find(r=>r.column===e.parent);if(!p)throw Error('Missing dependency parent');conditions.push(col(e.child,e.column)+' = '+col(e.parent,p.key));}
 const indices=members.map(r=>c.fields.findIndex(f=>f.name===r.column));if(indices.some(i=>i<0))throw Error('Missing reference field');
 if(cancelled())throw Error('Reference loading cancelled');
 const result=await query(`SELECT ${keys.map(k=>'CAST('+k+' AS CHAR)').join(', ')} FROM ${members.map(r=>ident(r.schema)+'.'+ident(r.table)+' AS '+aliases.get(r.column)).join(', ')} WHERE ${conditions.join(' AND ')} ORDER BY ${keys.join(', ')} LIMIT 1000`);
 if(result.truncated)throw Error('Reference query truncated');const values=result.rows.map(row=>{if(row.length!==indices.length)throw Error('Invalid reference tuple');return row.map(v=>{if(v.kind!=='text'||typeof v.value!=='string'||! /^-?\d{1,20}$/.test(v.value))throw Error('Unsupported reference value');return v.value;});});if(!values.length)throw Error('No valid reference combinations for '+members.map(r=>r.column).join(', '));pools.push({indices,values});
 }return (rows:Iterable<Cell[]>)=>validatedRows(sampleTuples(rows,pools,c.seed),pools);
}
export function* sampleTuples(rows:Iterable<Cell[]>,pools:{indices:number[];values:string[][]}[],seed:number):Generator<Cell[]>{let state=(seed^0x51f15e)>>>0;for(const row of rows){const next=[...row];for(const p of pools){state=(Math.imul(state,1664525)+1013904223)>>>0;const tuple=p.values[Math.floor(state/4294967296*p.values.length)];p.indices.forEach((index,i)=>{next[index]=tuple[i];});}yield next;}}
