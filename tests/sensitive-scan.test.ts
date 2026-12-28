import { describe,it,expect } from 'vitest';
import { scanSensitiveTable } from '../src/features/sensitive-detector/sensitive-scan';
const options={connectionId:'local',schema:'db',table:'users'};
const metadata=[{Field:'password',Type:'varchar(100)'},{Field:'other',Type:'varchar(100)'}];
describe('sensitive scan',()=>{
 it('defaults to metadata only',async()=>{let calls=0;const r=await scanSensitiveTable(async()=>{calls++;return metadata;},options);expect(calls).toBe(1);expect(r.findings[0].kind).toBe('password');});
 it('samples only unclassified columns and excludes raw values',async()=>{const r=await scanSensitiveTable(async(_,sql)=>sql.startsWith('SHOW')?metadata:[{sample_value:'test@example.com'}],{...options,sampleRows:5});expect(r.sampledColumns).toBe(1);expect(r.findings.some(f=>f.kind==='email')).toBe(true);expect(JSON.stringify(r)).not.toContain('test@example.com');});
 it('rejects invalid limits',async()=>{await expect(scanSensitiveTable(async()=>metadata,{...options,sampleRows:101})).rejects.toThrow();});
 it('sanitizes sample failures',async()=>{const r=await scanSensitiveTable(async(_,sql)=>{if(sql.startsWith('SHOW'))return metadata;throw Error('secret');},{...options,sampleRows:5});expect(r.unavailableColumns).toBe(1);});
});
