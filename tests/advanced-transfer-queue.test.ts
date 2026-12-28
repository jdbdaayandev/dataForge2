import {describe,it,expect} from 'vitest';
import {createTransferQueue,runTransferQueue,type QueueJob,type QueueAdapter} from '../src/features/transfer/advanced-transfer-queue';
const jobs:QueueJob[]=['a','b'].map(id=>({id,plan:{version:1,direction:'import',format:'csv',connectionId:'local',database:'demo',table:id,columns:['id'],batchSize:1,errorPolicy:'stop'}}));
function adapter(write:QueueAdapter['sink']['write']=async(_,rows)=>rows.length,close=async()=>{}):QueueAdapter{return {options:{sources:['id'],targets:[{name:'id',nullable:false,hasDefault:false,generated:false,autoIncrement:false,type:{kind:'integer',bits:8,unsigned:true}}],mappings:[{source:'id',target:'id'}],rules:[],batchSize:1,invalidPolicy:'stop'},source:(async function*(){yield ['1'];})(),sink:{write},close};}
describe('advanced transfer queue',()=>{
 it('rejects duplicate endpoints',()=>expect(()=>createTransferQueue([jobs[0],{...jobs[0],id:'other'}])).toThrow());
 it('runs sequentially and closes each adapter',async()=>{const order:string[]=[];const r=await runTransferQueue(jobs,async j=>{order.push(j.id);return adapter(undefined,async()=>{order.push('close');});});expect(order).toEqual(['a','close','b','close']);expect(r.status).toBe('completed');});
 it('stops on uncertain writes',async()=>{const r=await runTransferQueue(jobs,async()=>adapter(async()=>{throw Error('lost');}));expect(r.entries[0].result?.uncertain).toBe(true);expect(r.entries[1].status).toBe('pending');});
 it('stops on cleanup failure',async()=>{const r=await runTransferQueue(jobs,async()=>adapter(undefined,async()=>{throw Error('close');}));expect(r.entries[0].cleanupFailed).toBe(true);expect(r.entries[1].status).toBe('pending');});
 it('does not open cancelled jobs',async()=>{const c=new AbortController();c.abort();const r=await runTransferQueue(jobs,async()=>{throw Error('unexpected');},c.signal);expect(r.status).toBe('cancelled');expect(r.entries.every(e=>e.status==='pending')).toBe(true);});
});
