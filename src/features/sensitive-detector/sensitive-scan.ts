import { detectSensitiveData, type SensitiveFinding } from './sensitive-engine';
export type ScanRow = Readonly<Record<string, unknown>>;
export type ScanQuery = (connectionId:string, sql:string, limit:number)=>Promise<readonly ScanRow[]>;
export interface ScanOptions { connectionId:string; schema:string; table:string; sampleRows?:number }
export interface ScanReport { schema:string; table:string; columns:number; sampledColumns:number; unavailableColumns:number; eligibleColumns:number; findings:readonly SensitiveFinding[] }
function identifier(value:string):string {
 if(typeof value!=='string'||!value.trim()||value.length>64||/[\u0000-\u001f\u007f]/.test(value)) throw new Error('Invalid identifier');
 return '`'+value.replace(/`/g,'``')+'`';
}
export async function scanSensitiveTable(query:ScanQuery, options:ScanOptions):Promise<ScanReport>{
 const {connectionId,schema,table,sampleRows=0}=options;
 if(typeof connectionId!=='string'||!connectionId.trim()||!Number.isInteger(sampleRows)||sampleRows<0||sampleRows>100)throw new Error('Invalid scan options');
 const target=identifier(schema)+'.'+identifier(table);
 let rows:readonly ScanRow[];
 try { rows=await query(connectionId,`SHOW FULL COLUMNS FROM ${target}`,2001); } catch {throw new Error('Column metadata unavailable');}
 if(!Array.isArray(rows)||rows.length===0||rows.length>2000)throw new Error('Incomplete column metadata');
 const seen=new Set<string>();
 const columns=rows.map(row=>{if(!row||typeof row!=='object'||Array.isArray(row))throw new Error('Invalid column metadata');const name=row.Field; if(typeof name!=='string'||seen.has(name.toLowerCase()))throw new Error('Invalid column metadata'); identifier(name);seen.add(name.toLowerCase());return {name,type:typeof row.Type==='string'?row.Type:''};});
 const findings=[...detectSensitiveData(columns.map(c=>({column:c.name})))];
 const known=new Set(findings.map(f=>f.column));
 let sampledColumns=0,unavailableColumns=0;
 // Bound requests; skip already classified columns and binary/large object types.
 const eligible=columns.filter(c=>!known.has(c.name)&&/^(?:varchar|char|tinytext|text|mediumtext|longtext|enum|set)\b/i.test(c.type));
 if(sampleRows>0)for(const c of eligible.slice(0,50)){
  try {
   const samples=await query(connectionId,`SELECT LEFT(${identifier(c.name)}, 4097) AS sample_value FROM ${target} LIMIT ${sampleRows}`,sampleRows);
   if(!Array.isArray(samples)||samples.length>sampleRows||samples.some(r=>!r||typeof r!=='object'||!Object.prototype.hasOwnProperty.call(r,'sample_value')||(r.sample_value!==null&&(typeof r.sample_value!=='string'||r.sample_value.length>4096))))throw new Error('Invalid sample');
   findings.push(...detectSensitiveData([{column:c.name,values:samples.map(r=>r.sample_value)}]).filter(f=>f.evidence==='sample-pattern'));sampledColumns++;
  }catch{unavailableColumns++;}
 }
 return {schema,table,columns:columns.length,sampledColumns,unavailableColumns,eligibleColumns:eligible.length,findings};
}
