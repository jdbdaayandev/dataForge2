import {describe,it,expect} from 'vitest';
import {detectSensitiveColumns as detect} from '../src/features/anonymization/sensitive-detector';
describe('sensitive detector',()=>{
 it('recognizes metadata without rows',()=>expect(detect(['firstName','password_hash'],[]).findings.map(f=>f.kind)).toEqual(['name','password']));
 it('detects email samples without returning values',()=>{const r=detect(['value'],[['a@example.test'],['b@example.test']]);expect(r.findings[0].kind).toBe('email');expect(JSON.stringify(r)).not.toContain('@example');});
 it('recognizes Philippine mobile numbers',()=>expect(detect(['mobile_number'],[['09171234567'],['+639181234567']]).findings[0].confidence).toBe('high'));
 it('does not infer government IDs from generic numeric columns',()=>expect(detect(['number'],[['123456789'],['987654321']]).findings).toEqual([]));
 it('recognizes named government ID formats',()=>expect(detect(['tin','sss','philhealth'],[['123-456-789','12-1234567-1','12-123456789-1']]).findings.map(f=>f.sampleMatches)).toEqual([1,1,1]));
 it('bounds samples',()=>expect(detect(['email'],[['a@b.test'],['b@b.test']],1)).toMatchObject({sampledRows:1,truncated:true}));
 it('rejects sparse rows',()=>expect(()=>detect(['email'],[Array(1)])).toThrow());
});
