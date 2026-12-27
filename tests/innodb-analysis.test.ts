import { describe, expect, it } from 'vitest';
import { blockingSummary, deadlockSummary } from '../src/features/administration/innodb-analysis';
describe('InnoDB analysis',()=>{
 it('deduplicates lock edges',()=>expect(blockingSummary([['1','2'],['1','2'],['3','2']])).toEqual({waiting:2,blockers:1,edges:2,top:{id:'2',count:2}}));
 it('handles empty snapshots',()=>expect(blockingSummary([]).top).toBeNull());
 it('extracts victim and transaction count',()=>expect(deadlockSummary('LATEST DETECTED DEADLOCK\n*** (1) TRANSACTION:\n*** (2) TRANSACTION:\n*** WE ROLL BACK TRANSACTION (2)\nTRANSACTIONS\nother')).toMatchObject({found:true,transactions:2,victim:'2'}));
 it('handles missing section',()=>expect(deadlockSummary('TRANSACTIONS').found).toBe(false));
});
