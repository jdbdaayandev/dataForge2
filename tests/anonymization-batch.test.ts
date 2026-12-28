import {describe,it,expect} from 'vitest';
import {executeAnonymization,type AnonymizationAdapter} from '../src/features/anonymization/anonymization-batch';
const tables=[{id:'users',columns:[{name:'name',nullable:false,protected:false,maxCharacters:80}]}];
const profile={version:1,id:'demo',name:'Demo',rules:[{table:'users',column:'name',kind:'redact'}],relationships:[]};
const key=new Uint8Array(32);
function adapter(overrides:Partial<AnonymizationAdapter>={}):AnonymizationAdapter{return {async verifySeparateEmptyDestination(){return true;},async *read(){yield ['private'];yield ['private2'];},async insert(){},...overrides};}
describe('anonymization batch',()=>{
 it('inserts masked batches',async()=>{const sizes:number[]=[];const r=await executeAnonymization(profile,tables,key,adapter({async insert(_,rows){sizes.push(rows.length);expect(rows[0][0]).toBe('********');}}),{batchSize:1});expect(sizes).toEqual([1,1]);expect(r.confirmed).toBe(2);});
 it('rejects unverified destination',async()=>{await expect(executeAnonymization(profile,tables,key,adapter({async verifySeparateEmptyDestination(){return false;}}))).rejects.toThrow();});
 it('never retries uncertain writes',async()=>{let calls=0;const r=await executeAnonymization(profile,tables,key,adapter({async insert(){calls++;throw Error('private');}}),{batchSize:1});expect(calls).toBe(1);expect(r.status).toBe('uncertain');expect(r.uncertain).toBe(1);expect(JSON.stringify(r)).not.toContain('private');});
 it('cancels between commits',async()=>{const controller=new AbortController();const r=await executeAnonymization(profile,tables,key,adapter(),{batchSize:1,signal:controller.signal,onProgress(){controller.abort();}});expect(r.status).toBe('cancelled');expect(r.confirmed).toBe(1);});
});
