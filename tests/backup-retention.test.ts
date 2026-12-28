import {describe,it,expect} from 'vitest';
import {planRetention, type BackupReceipt} from '../src/features/backup/backup-retention';
const receipt=(n:number,taskId='a'):BackupReceipt=>({taskId,jobId:`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`,destination:`/backup/${n}.sql`,completedAt:n,bytes:'10'});
const rows=[receipt(1),receipt(2),receipt(3),receipt(4,'b')];
describe('retention planning',()=>{
 it('keeps latest and isolates tasks',()=>expect(planRetention('a',rows,{keepLatest:2},rows[2].jobId,10)).toEqual([rows[0]]));
 it('protects successful job',()=>expect(planRetention('a',rows,{keepLatest:1},rows[0].jobId,10)).toEqual([rows[1]]));
 it('honors age threshold',()=>expect(planRetention('a',rows,{keepLatest:1,maxAgeDays:1},rows[2].jobId,10)).toEqual([]));
 it('requires success evidence',()=>expect(()=>planRetention('a',rows,{keepLatest:1},'missing',10)).toThrow());
 it('rejects duplicate receipts',()=>expect(()=>planRetention('a',[...rows,rows[0]],{keepLatest:1},rows[2].jobId,10)).toThrow());
 it('rejects zero retention',()=>expect(()=>planRetention('a',rows,{keepLatest:0},rows[2].jobId,10)).toThrow());
});
