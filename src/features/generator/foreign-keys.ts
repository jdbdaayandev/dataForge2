import type {Cell,Config} from './generator';
import type {Metadata} from './table-mapping';
export type Reference={name:string;column:string;schema:string;table:string;key:string};
const ident=(s:string)=>{if(!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s))throw Error('Unsupported reference identifier.');return '`'+s+'`';};
export function references(meta:Metadata,table:string):Reference[]{
 const rows=meta.keys.filter(r=>r[0]===table);const seen=new Set<string>();
 return rows.map(([,name,column,schema,target,key])=>{if(!name||!column||!schema||!target||!key)throw Error('Incomplete foreign key metadata.');if(seen.has(name)||rows.filter(r=>r[2]===column).length>1)throw Error('Composite or overlapping foreign keys require advanced mapping.');seen.add(name);[column,schema,target,key].forEach(ident);if(['mysql','sys','information_schema','performance_schema'].includes(schema.toLowerCase()))throw Error('System references are unsupported.');return {name,column,schema,table:target,key};});
}
export type QueryResult={rows:{kind:string;value?:string}[][];truncated?:boolean};
export async function loadReferences(meta:Metadata,c:Config,query:(sql:string)=>Promise<QueryResult>,cancelled:()=>boolean=()=>false){
 const pools:{index:number;values:string[]}[]=[];for(const ref of references(meta,c.table)){
 if(cancelled())throw Error('Reference loading cancelled.');const index=c.fields.findIndex(f=>f.name===ref.column);if(index<0)throw Error('Missing mapped foreign key: '+ref.column);
 const key=ident(ref.key);const result=await query(`SELECT CAST(${key} AS CHAR) FROM ${ident(ref.schema)}.${ident(ref.table)} WHERE ${key} IS NOT NULL ORDER BY ${key} LIMIT 1000`);
 if(result.truncated)throw Error('Reference query was truncated.');const values=result.rows.map(r=>{const v=r[0];if(v?.kind!=='text'||typeof v.value!=='string'||! /^-?\d{1,20}$/.test(v.value))throw Error('Only integer reference values are supported.');return v.value;});if(!values.length)throw Error('Empty reference table: '+ref.schema+'.'+ref.table);pools.push({index,values});
 }
 return (rows:Iterable<Cell[]>)=>sampleReferences(rows,pools,c.seed);
}
export function* sampleReferences(rows:Iterable<Cell[]>,pools:{index:number;values:string[]}[],seed:number):Generator<Cell[]>{let state=(seed^0x51f15e)>>>0;for(const row of rows){const next=[...row];for(const p of pools){state=(Math.imul(state,1664525)+1013904223)>>>0;next[p.index]=p.values[Math.floor(state/4294967296*p.values.length)];}yield next;}}
