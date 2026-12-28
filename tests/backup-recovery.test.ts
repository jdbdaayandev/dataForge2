import {describe,it,expect} from 'vitest';
import {backupNotice,needsBackupReview} from '../src/features/backup/backup-recovery';
import type {BackupHistoryEntry} from '../src/features/backup/backup-history';
const entry:BackupHistoryEntry={jobId:'j',taskId:'t',startedAt:1,finishedAt:2,status:'unconfirmed',destination:'/secret/file.sql'};
describe('backup recovery',()=>{
 it('does not expose output paths in notifications',()=>expect(backupNotice(entry).message).not.toContain('/secret'));
 it('requires review of unconfirmed runs even after a successful run',()=>expect(needsBackupReview([{...entry,status:'completed'},entry],'t')).toBe(true));
 it('isolates tasks',()=>expect(needsBackupReview([entry],'other')).toBe(false));
 it('does not flag completed runs',()=>expect(needsBackupReview([{...entry,status:'completed'}],'t')).toBe(false));
});
