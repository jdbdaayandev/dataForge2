import {describe,it,expect} from 'vitest';
import {sample,advancedMetrics,intervalRatio} from '../src/features/administration/performance-metrics';
const s=(at:number,values:Record<string,number>)=>sample(Object.entries(values).map(([name,value])=>({name,value:String(value)})),at);
describe('advanced performance metrics',()=>{
 const a=s(1000,{uptime:10,innodb_buffer_pool_reads:10,innodb_buffer_pool_read_requests:100,threads_created:5,connections:20,created_tmp_disk_tables:2,created_tmp_tables:10,slow_queries:2,table_locks_waited:1,aborted_connects:1,aborted_clients:1});
 const b=s(3000,{uptime:12,innodb_buffer_pool_reads:11,innodb_buffer_pool_read_requests:200,threads_created:6,connections:30,created_tmp_disk_tables:4,created_tmp_tables:20,slow_queries:6,table_locks_waited:3,aborted_connects:3,aborted_clients:5});
 it('calculates interval ratios',()=>{const m=advancedMetrics(a,b);expect(m.bufferHit).toBeCloseTo(99);expect(m.threadHit).toBeCloseTo(90);expect(m.diskTemp).toBe(20);});
 it('calculates rates',()=>{expect(advancedMetrics(a,b)).toMatchObject({slow:2,locks:1,aborted:1,abortedClients:2});});
 it('handles missing baseline',()=>expect(advancedMetrics(undefined,b).bufferHit).toBeNull());
 it('handles zero activity',()=>expect(intervalRatio(a,{...a,at:3000},'threads_created','connections')).toBeNull());
 it('handles reset',()=>expect(advancedMetrics(b,{...a,at:5000}).slow).toBeNull());
 it('rejects inconsistent ratios',()=>expect(intervalRatio(s(0,{uptime:1,x:0,y:0}),s(1000,{uptime:2,x:2,y:1}),'x','y')).toBeNull());
});
