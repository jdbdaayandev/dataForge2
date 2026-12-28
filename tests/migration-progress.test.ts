import {describe,it,expect} from 'vitest';
import {streamMigration,type StreamAdapter,type StreamRequest,type StreamProgress} from '../src/features/migration/migration-stream';
const r:StreamRequest={source:{connectionId:'a',database:'a'},target:{connectionId:'b',database:'b'},sourceTable:'t',targetTable:'t',sourceColumns:['id'],targetColumns:['id'],batchSize:1};
const adapter=():StreamAdapter=>({async verify(){},async *read(){yield ['1'];yield ['2'];},async insert(_,rows){return rows.length;},async close(){}});
describe('migration progress',()=>{
 it('reports confirmed batches and terminal status',async()=>{const events:StreamProgress[]=[];await streamMigration(r,adapter(),undefined,p=>events.push(p));expect(events.at(-1)).toMatchObject({phase:'completed',confirmedRows:2,confirmedBatches:2});});
 it('cancels before next write',async()=>{const c=new AbortController();const result=await streamMigration(r,adapter(),c.signal,p=>{if(p.confirmedRows===1)c.abort();});expect(result).toMatchObject({status:'cancelled',confirmedRows:1,uncertainBatch:false});});
 it('preserves uncertain commit on cancellation',async()=>{const c=new AbortController();const result=await streamMigration(r,{...adapter(),async insert(){c.abort();throw Error('lost connection');}},c.signal);expect(result).toMatchObject({status:'failed',uncertainBatch:true});});
 it('isolates observer errors',async()=>expect(await streamMigration(r,adapter(),undefined,()=>{throw Error('observer');})).toMatchObject({status:'completed',confirmedRows:2}));
 it('reports cleanup failure',async()=>{const events:StreamProgress[]=[];await streamMigration(r,{...adapter(),async close(){throw Error('close');}},undefined,p=>events.push(p));expect(events.at(-1)).toMatchObject({phase:'failed',confirmedRows:2});});
});
