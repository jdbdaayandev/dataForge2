import { describe,it,expect } from 'vitest';
import { collectSecurityMetadata, SECURITY_ACCOUNTS_SQL, SECURITY_LOCKS_SQL } from '../src/features/security-auditor/security-metadata';
import { auditSecurity } from '../src/features/security-auditor/security-engine';
describe('security metadata',()=>{
 it('reports partial privileges and lock status',async()=>{const r=await collectSecurityMetadata(async(_,sql)=>sql===SECURITY_ACCOUNTS_SQL?[{User:'app',Host:'%',ssl_type:'',Super_priv:'Y',File_priv:'N',Shutdown_priv:'N',Create_user_priv:'N',Grant_priv:'N'}]:sql===SECURITY_LOCKS_SQL?[{User:'app',Host:'%',account_locked:'N'}]:[{Variable_name:'local_infile',Value:'ON'}],'local');expect(r.snapshot.accountsComplete).toBe(false);expect(auditSecurity(r.snapshot).findings.some(f=>f.rule==='elevated-privileges')).toBe(true);});
 it('handles denied access without claiming clean inventory',async()=>{const r=await collectSecurityMetadata(async()=>{throw new Error('denied');},'local');expect(r.snapshot.accounts).toBeUndefined();expect(auditSecurity(r.snapshot).unknown.length).toBeGreaterThan(0);});
 it('rejects duplicate accounts',async()=>{const r=await collectSecurityMetadata(async(_,sql)=>sql===SECURITY_ACCOUNTS_SQL?[{User:'a',Host:'%'},{User:'a',Host:'%'}]:[],'local');expect(r.snapshot.accounts).toBeUndefined();});
});
