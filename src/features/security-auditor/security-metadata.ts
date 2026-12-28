import type { AuditAccount, AuditSnapshot } from './security-engine';
export const SECURITY_VARIABLES_SQL = "SHOW GLOBAL VARIABLES WHERE Variable_name IN ('local_infile','require_secure_transport','skip_grant_tables','general_log')";
export const SECURITY_ACCOUNTS_SQL = 'SELECT User, Host, ssl_type, Super_priv, File_priv, Shutdown_priv, Create_user_priv, Grant_priv FROM mysql.user LIMIT 10001';
export const SECURITY_LOCKS_SQL = 'SELECT User, Host, account_locked FROM mysql.user LIMIT 10001';
export type SecurityRow = Readonly<Record<string,string|null>>;
export type SecurityQuery = (connectionId:string,sql:string)=>Promise<readonly SecurityRow[]>;
export interface SecurityCollection { snapshot: AuditSnapshot; notices: readonly string[] }
function yesNo(v: string|null|undefined):boolean|undefined { return v==='Y'?true:v==='N'?false:undefined; }
function identity(r:SecurityRow):string { if(typeof r.User!=='string'||typeof r.Host!=='string'||!r.Host||r.User.length>256||r.Host.length>256) throw new Error('Invalid account identity'); return JSON.stringify([r.User,r.Host]); }
function inventory(rows:readonly SecurityRow[]) { if(rows.length>10000) throw new Error('Account limit exceeded'); const map=new Map<string,SecurityRow>(); for(const r of rows){const id=identity(r);if(map.has(id))throw new Error('Duplicate account');map.set(id,r);}return map; }
export async function collectSecurityMetadata(query:SecurityQuery,connectionId:string):Promise<SecurityCollection>{
 if(!connectionId.trim())throw new Error('Connection required');
 const notices:string[]=[]; const variables:Record<string,string>=Object.create(null);
 try { const rows=await query(connectionId,SECURITY_VARIABLES_SQL); if(rows.length>4)throw new Error('Unexpected variables'); for(const r of rows){const k=r.Variable_name?.toLowerCase();if(k&&['local_infile','require_secure_transport','skip_grant_tables','general_log'].includes(k)&&typeof r.Value==='string'){if(k in variables)throw new Error('Duplicate variable');variables[k]=r.Value;}} } catch {for(const k of Object.keys(variables))delete variables[k];notices.push('Server variables unavailable or invalid.');}
 let accounts:AuditAccount[]|undefined;
 try {const rows=inventory(await query(connectionId,SECURITY_ACCOUNTS_SQL)); let locks=new Map<string,SecurityRow>();try{locks=inventory(await query(connectionId,SECURITY_LOCKS_SQL));if(locks.size!==rows.size||[...rows.keys()].some(k=>!locks.has(k)))throw new Error('Inventory changed');}catch{locks.clear();notices.push('Account lock status unavailable or inventory changed.');}
 accounts=[...rows].map(([id,r])=>{const fields=[['Super_priv','SUPER'],['File_priv','FILE'],['Shutdown_priv','SHUTDOWN'],['Create_user_priv','CREATE USER']] as const;const known=fields.every(([k])=>yesNo(r[k])!==undefined);return {user:r.User!,host:r.Host!,locked:yesNo(locks.get(id)?.account_locked),tlsRequired:r.ssl_type===''?false:['ANY','X509','SPECIFIED'].includes(r.ssl_type??'')?true:undefined,grantOption:yesNo(r.Grant_priv),globalPrivileges:fields.filter(([k])=>yesNo(r[k])===true).map(([,p])=>p),globalPrivilegesComplete:known};});
 }catch{notices.push('Account inventory unavailable, invalid or exceeds collection limit.');}
 notices.push('Only selected static global privileges are inspected; roles, dynamic and effective privileges are not assessed.');
 return {snapshot:{variables,accounts,accountsComplete:false},notices};
}
