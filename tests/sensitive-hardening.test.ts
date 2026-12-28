import {it,expect} from 'vitest';
import {detectSensitiveData} from '../src/features/sensitive-detector/sensitive-engine';
import {scanSensitiveTable} from '../src/features/sensitive-detector/sensitive-scan';
const opts={connectionId:'local',schema:'db',table:'users',sampleRows:1};
it('rejects case-insensitive duplicate names',()=>expect(()=>detectSensitiveData([{column:'Email'},{column:'email'}])).toThrow());
it('rejects malformed metadata safely',async()=>{await expect(scanSensitiveTable(async()=>[null as never],opts)).rejects.toThrow('Invalid column metadata');});
it('reports oversized samples as unavailable',async()=>{const r=await scanSensitiveTable(async(_,sql)=>sql.startsWith('SHOW')?[{Field:'value',Type:'text'}]:[{sample_value:'x'.repeat(4097)}],opts);expect(r.unavailableColumns).toBe(1);expect(r.sampledColumns).toBe(0);});
it('reports eligible columns beyond scan cap',async()=>{const r=await scanSensitiveTable(async(_,sql)=>sql.startsWith('SHOW')?Array.from({length:51},(_,i)=>({Field:`value_${i}`,Type:'text'})):[{sample_value:null}],opts);expect(r.eligibleColumns).toBe(51);expect(r.sampledColumns).toBe(50);});
