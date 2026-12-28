import {compileAnonymization} from "./anonymization-compiler";
import type {MaskValue} from "./masking-engine";
import type {RelationshipTable} from "./relationship-engine";
export interface PreviewSample {table:string;rows:Iterable<readonly MaskValue[]>}
/** Read-only, bounded sample. Reports never contain original or replacement cell values. */
export async function previewAnonymization(profile:unknown,tables:readonly RelationshipTable[],samples:readonly PreviewSample[],secret:Uint8Array,limit=100){
 if(!Number.isInteger(limit)||limit<1||limit>1000||!tables.length||tables.length>1000)throw Error('Invalid preview limits.');
 const compiled=await compileAnonymization(profile,tables,secret);
 const seen=new Set<string>();for(const s of samples){if(!compiled.affectedTables.includes(s.table)||seen.has(s.table))throw Error('Unknown or duplicate sample table.');seen.add(s.table);}
 const results:{table:string;checked:number;changed:number;unchanged:number;invalid:number;truncated:boolean;issues:{row:number;code:'invalid-row'}[]}[]=[];
 let total=0;
 for(const table of compiled.affectedTables){const result={table,checked:0,changed:0,unchanged:0,invalid:0,truncated:false,issues:[] as {row:number;code:'invalid-row'}[]};results.push(result);
 for(const row of samples.find(s=>s.table===table)?.rows??[]){if(result.checked>=limit||total>=10000){result.truncated=true;break;}result.checked++;total++;
 try{const output=await compiled.transform(table,row);if(output.some((v,i)=>v!==row[i]))result.changed++;else result.unchanged++;
 }catch{result.invalid++;if(result.issues.length<100)result.issues.push({row:result.checked,code:'invalid-row'});}}
 }
 return {tables:results,checked:total,invalid:results.reduce((n,r)=>n+r.invalid,0),unsampledTables:results.filter(r=>!r.checked).map(r=>r.table),sampleOnly:true as const};
}
