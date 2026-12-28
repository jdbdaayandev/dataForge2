import {it,expect} from 'vitest';
import {auditSecurity} from '../src/features/security-auditor/security-engine';
import {collectSecurityMetadata,SECURITY_ACCOUNTS_SQL,SECURITY_LOCKS_SQL} from '../src/features/security-auditor/security-metadata';
it('retains known elevated privileges when other fields are missing',async()=>{
 const r=await collectSecurityMetadata(async(_,sql)=>sql===SECURITY_ACCOUNTS_SQL?[{User:'app',Host:'localhost',File_priv:'Y'}]:[],'local');
 const report=auditSecurity(r.snapshot);
 expect(report.findings.some(f=>f.rule==='elevated-privileges')).toBe(true);
 expect(report.unknown).toContain('app @ localhost: global privileges');
});
it('does not trust mismatched lock inventory',async()=>{
 const r=await collectSecurityMetadata(async(_,sql)=>sql===SECURITY_ACCOUNTS_SQL?[{User:'',Host:'%'}]:sql===SECURITY_LOCKS_SQL?[{User:'other',Host:'%',account_locked:'Y'}]:[],'local');
 expect(auditSecurity(r.snapshot).findings.some(f=>f.rule==='anonymous-account')).toBe(true);
});
it('rejects array variable snapshots',()=>expect(()=>auditSecurity({variables:[] as unknown as Record<string,string>})).toThrow());
it('does not expose raw database errors',async()=>{const r=await collectSecurityMetadata(async()=>{throw new Error('secret-token');},'local');expect(JSON.stringify(r)).not.toContain('secret-token');});
