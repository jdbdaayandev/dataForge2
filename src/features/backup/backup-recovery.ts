import type {BackupHistoryEntry} from './backup-history';
export type BackupNotice={jobId:string;status:'completed'|'unconfirmed';message:string};
export function backupNotice(entry:BackupHistoryEntry):BackupNotice{return {jobId:entry.jobId,status:entry.status,message:entry.status==='completed'?'Scheduled backup completed.':'Backup outcome unconfirmed. Inspect the destination before retrying.'};}
export function needsBackupReview(entries:readonly BackupHistoryEntry[],taskId:string):boolean{return entries.some(e=>e.taskId===taskId&&e.status==='unconfirmed');}
