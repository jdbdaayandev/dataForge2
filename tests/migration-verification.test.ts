import {describe,it,expect} from 'vitest';
import {verifyMigration,type VerificationEvidence} from '../src/features/migration/migration-verification';
import type {StreamResult} from '../src/features/migration/migration-stream';
const result:StreamResult={status:'completed',confirmedRows:8,skippedDuplicates:2,uncertainBatch:false};
const evidence:VerificationEvidence={sourceSnapshotRows:10n,targetBeforeRows:20n,targetAfterRows:28n,consistentCounts:true};
describe('migration verification',()=>{
 it('reconciles duplicates without counting them as inserts',()=>expect(verifyMigration(result,evidence)).toMatchObject({status:'counts-match',expectedTargetRows:'28',processedRows:'10',contentCheck:'not-checked'}));
 it('detects target mismatch',()=>expect(verifyMigration(result,{...evidence,targetAfterRows:29n}).status).toBe('mismatch'));
 it('detects incomplete source coverage',()=>expect(verifyMigration(result,{...evidence,sourceSnapshotRows:11n}).status).toBe('mismatch'));
 it('does not verify uncertain commits',()=>expect(verifyMigration({...result,uncertainBatch:true},evidence).status).toBe('inconclusive'));
 it('does not verify concurrent counts',()=>expect(verifyMigration(result,{...evidence,consistentCounts:false}).status).toBe('inconclusive'));
 it('detects content mismatch',()=>expect(verifyMigration(result,{...evidence,contentCheck:'mismatch'}).status).toBe('mismatch'));
 it('rejects invalid counters',()=>expect(()=>verifyMigration({...result,confirmedRows:-1},evidence)).toThrow());
 it('handles large counts exactly',()=>expect(verifyMigration(result,{...evidence,targetBeforeRows:9007199254740993n,targetAfterRows:9007199254741001n}).expectedTargetRows).toBe('9007199254741001'));
});
