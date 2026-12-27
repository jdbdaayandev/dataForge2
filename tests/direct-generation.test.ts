import {describe,it,expect} from 'vitest';
import {insertGenerated} from '../src/features/generator/direct-generation';
import type {Config} from '../src/features/generator/generator';
const config:Config={schema:'test_db',table:'users',rows:1001,seed:42,fields:[{name:'id',kind:'sequence'}]};
describe('direct generation',()=>{
 it('sends bounded ordered batches',async()=>{const sizes:number[]=[];const n=await insertGenerated(config,async rows=>{sizes.push(rows.length);return rows.length;},()=>false,()=>{});expect(sizes).toEqual([500,500,1]);expect(n).toBe(1001);});
 it('stops after committed batch',async()=>{let stop=false;expect(await insertGenerated(config,async rows=>{stop=true;return rows.length;},()=>stop,()=>{})).toBe(500);});
 it('rejects system schema',async()=>{await expect(insertGenerated({...config,schema:'mysql'},async()=>0,()=>false,()=>{})).rejects.toThrow('non-system');});
 it('reports confirmed rows on failure',async()=>{let calls=0;await expect(insertGenerated(config,async rows=>{if(++calls===2)throw Error('failed');return rows.length;},()=>false,()=>{})).rejects.toThrow('500 rows confirmed');});
});
