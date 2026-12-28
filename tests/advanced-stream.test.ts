import {describe,it,expect} from 'vitest';
import {streamAdvancedTransfer,type StreamOptions} from '../src/features/transfer/advanced-stream';
const options:StreamOptions={sources:['id'],targets:[{name:'id',nullable:false,hasDefault:false,generated:false,autoIncrement:false,type:{kind:'integer',bits:8,unsigned:true}}],mappings:[{source:'id',target:'id'}],rules:[],batchSize:2,invalidPolicy:'stop'};
async function* rows(...values:string[]){for(const v of values)yield [v];}
describe('advanced streaming',()=>{
 it('writes bounded batches',async()=>{const sizes:number[]=[];const r=await streamAdvancedTransfer(options,rows('1','2','3'),{async write(_,b){sizes.push(b.length);return b.length;}});expect(sizes).toEqual([2,1]);expect(r.confirmed).toBe(3);});
 it('stops on invalid rows',async()=>{const r=await streamAdvancedTransfer(options,rows('1','256'),{async write(){throw Error('unexpected');}});expect(r).toMatchObject({status:'failed',reason:'validation',confirmed:0,invalid:1});});
 it('skips invalid rows explicitly',async()=>{const r=await streamAdvancedTransfer({...options,invalidPolicy:'skip'},rows('1','256','2'),{async write(_,b){return b.length;}});expect(r).toMatchObject({status:'completed',confirmed:2,invalid:1});});
 it('stops on uncertain writes',async()=>{const r=await streamAdvancedTransfer(options,rows('1','2','3'),{async write(){throw Error('lost connection');}});expect(r).toMatchObject({status:'failed',uncertain:true,read:2});});
 it('cancels after a committed batch',async()=>{const c=new AbortController();const r=await streamAdvancedTransfer({...options,signal:c.signal},rows('1','2','3'),{async write(_,b){c.abort();return b.length;}});expect(r).toMatchObject({status:'cancelled',confirmed:2,uncertain:false});});
});
