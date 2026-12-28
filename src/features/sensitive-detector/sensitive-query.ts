import { executeQuery } from '../query/query.service';
import { scanSensitiveTable, type ScanOptions, type ScanRow } from './sensitive-scan';
export function loadSensitiveScan(options:ScanOptions){
 return scanSensitiveTable(async(connectionId,sql,limit)=>{
  const result=await executeQuery({connectionId,database:null,sql,resultLimit:limit,timeoutSeconds:15});
  if(result.truncated||result.rows.length>limit)throw new Error('Incomplete scan result');
  return result.rows.map(row=>{const out:Record<string,unknown>=Object.create(null);result.columns.forEach((c,i)=>{const v=row[i];if(!v||v.kind==='hex'||c.name in out)throw new Error('Unexpected scan cell');out[c.name]=v.kind==='null'?null:v.value;});return out as ScanRow;});
 },options);
}
