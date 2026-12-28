import { executeQuery } from '../query/query.service';
import { collectIndexMetadata, type MetadataRow } from './index-metadata';
/** Only generated metadata queries are passed to the existing connection service. */
export function loadIndexMetadata(connectionId:string,schema:string,table:string){
 return collectIndexMetadata(async (id,sql)=>{
  const result=await executeQuery({connectionId:id,database:null,sql,resultLimit:8193,timeoutSeconds:15});
  if(result.truncated||result.rows.length>8192) throw new Error('Index metadata truncated');
  return result.rows.map(row=>{const out:MetadataRow=Object.create(null); result.columns.forEach((c,i)=>{const v=row[i];if(!v||v.kind==='hex') throw new Error('Unexpected metadata cell');out[c.name]=v.kind==='null'?null:v.value;});return out;});
 },connectionId,schema,table);
}
