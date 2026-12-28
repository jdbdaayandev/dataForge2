import {it,expect} from 'vitest';
import {executeAnonymization,type AnonymizationAdapter} from '../src/features/anonymization/anonymization-batch';
import {compileAnonymization} from '../src/features/anonymization/anonymization-compiler';
const tables=[{id:'users',columns:[{name:'name',nullable:false,protected:false,maxCharacters:80}]}];
const profile={version:1,id:'demo',name:'Demo',rules:[{table:'users',column:'name',kind:'redact'}],relationships:[]};
const key=new Uint8Array(32);
it('does not read after cancellation during destination verification',async()=>{const c=new AbortController();let reads=0;const a:AnonymizationAdapter={async verifySeparateEmptyDestination(){c.abort();return true;},async *read(){reads++;yield ['private'];},async insert(){throw Error('unexpected');}};expect((await executeAnonymization(profile,tables,key,a,{signal:c.signal})).status).toBe('cancelled');expect(reads).toBe(0);});
it('counts original batch even if adapter mutates its array',async()=>{const a:AnonymizationAdapter={async verifySeparateEmptyDestination(){return true;},async *read(){yield ['private'];},async insert(_,rows){(rows as unknown[]).length=0;}};expect((await executeAnonymization(profile,tables,key,a)).confirmed).toBe(1);});
it('rejects malformed metadata',async()=>{await expect(compileAnonymization(profile,[{...tables[0],id:123}] as unknown as typeof tables,key)).rejects.toThrow('Invalid table metadata.');});
