import { executeQuery } from '../query/query.service';
import { collectSecurityMetadata, SECURITY_ACCOUNTS_SQL, SECURITY_LOCKS_SQL, SECURITY_VARIABLES_SQL, type SecurityRow } from './security-metadata';
export function loadSecurityMetadata(connectionId:string){return collectSecurityMetadata(async(id,sql)=>{
 if(![SECURITY_ACCOUNTS_SQL,SECURITY_LOCKS_SQL,SECURITY_VARIABLES_SQL].includes(sql))throw new Error('Unsupported security query');
 const result=await executeQuery({connectionId:id,database:null,sql,resultLimit:10001,timeoutSeconds:15});
 if(result.truncated||result.rows.length>10000)throw new Error('Security metadata truncated');
 return result.rows.map(row=>{const out:Record<string,string|null>=Object.create(null);result.columns.forEach((c,i)=>{const v=row[i];if(!v||v.kind==='hex'||c.name in out)throw new Error('Unexpected metadata cell');out[c.name]=v.kind==='null'?null:v.value;});return out as SecurityRow;});
 },connectionId);}
