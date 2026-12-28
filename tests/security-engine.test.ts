import { describe, it, expect } from 'vitest';
import { auditSecurity } from '../src/features/security-auditor/security-engine';
describe('security auditor', () => {
  it('flags disabled grant enforcement', () => expect(auditSecurity({variables:{skip_grant_tables:'ON'}}).findings[0].rule).toBe('skip_grant_tables'));
  it('does not treat missing settings as safe', () => expect(auditSecurity({variables:{}}).unknown).toContain('require_secure_transport'));
  it('flags anonymous and broad host accounts', () => expect(auditSecurity({variables:{},accounts:[{user:'',host:'%'}]}).findings.map(f=>f.rule)).toEqual(['anonymous-account','broad-host']));
  it('reviews powerful grants', () => expect(auditSecurity({variables:{},accounts:[{user:'app',host:'localhost',globalPrivileges:['FILE']}]}).findings[0].rule).toBe('elevated-privileges'));
  it('skips locked accounts', () => expect(auditSecurity({variables:{},accounts:[{user:'',host:'%',locked:true}]}).findings).toHaveLength(0));
  it('rejects duplicate identities', () => expect(()=>auditSecurity({variables:{},accounts:[{user:'a',host:'localhost'},{user:'a',host:'localhost'}]})).toThrow());
  it('does not flag account TLS when server enforces transport', () => expect(auditSecurity({variables:{require_secure_transport:'ON'},accounts:[{user:'a',host:'localhost',tlsRequired:false}]}).findings).toHaveLength(0));
});
