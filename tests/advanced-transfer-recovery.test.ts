import {describe,it,expect} from 'vitest';
import {assessTransferEntry,assessTransferRecovery} from '../src/features/transfer/advanced-transfer-recovery';
import type {QueueEntry} from '../src/features/transfer/advanced-transfer-queue';
const entry=(over:Partial<NonNullable<QueueEntry['result']>>={}):QueueEntry=>({id:'a',status:'failed',result:{status:'failed',read:10,confirmed:5,invalid:1,batches:1,uncertain:false,issues:[],...over}});
describe('transfer recovery',()=>{
 it('blocks uncertain writes',()=>expect(assessTransferEntry(entry({uncertain:true})).action).toBe('review-destination'));
 it('protects committed rows',()=>expect(assessTransferEntry(entry()).action).toBe('review-partial'));
 it('rejects inconsistent counters',()=>expect(assessTransferEntry(entry({confirmed:20})).action).toBe('review-destination'));
 it('reviews cleanup failures',()=>expect(assessTransferEntry({...entry(),cleanupFailed:true}).action).toBe('review-cleanup'));
 it('reports rejected rows on completion',()=>expect(assessTransferEntry({...entry({status:'completed',confirmed:9}),status:'completed'}).action).toBe('review-rejected'));
 it('never authorizes automatic retry',()=>expect(assessTransferRecovery({status:'failed',entries:[entry(),{id:'b',status:'pending'}]}).automaticRetry).toBe(false));
});
