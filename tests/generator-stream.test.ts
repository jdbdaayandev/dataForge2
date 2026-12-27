import {describe,it,expect} from 'vitest';
import {streamChunks,writeAll} from '../src/features/generator/stream-export';
import type {Config} from '../src/features/generator/generator';
const c:Config={table:'test',rows:1001,seed:42,fields:[{name:'id',kind:'sequence'}]};
describe('generator streaming',()=>{
 it('counts exact rows across chunks',()=>{expect([...streamChunks(c)].map(x=>x.rows)).toEqual([500,500,1]);});
 it('supports million-row configurations lazily',()=>{expect(streamChunks({...c,rows:1000000}).next().value.rows).toBe(500);});
 it('handles short writes',async()=>{const out:number[]=[];await writeAll(async b=>{out.push(...b.subarray(0,2));return Math.min(2,b.length);},new Uint8Array([1,2,3,4,5]));expect(out).toEqual([1,2,3,4,5]);});
 it('rejects zero writes',async()=>{await expect(writeAll(async()=>0,new Uint8Array([1]))).rejects.toThrow();});
});
