import type {BackupStorage} from './backup-task-store';
export type BackupHistoryEntry={jobId:string;taskId:string;startedAt:number;finishedAt:number;status:'completed'|'unconfirmed';destination:string;rows?:string;bytes?:string};
const KEY='hexora.backup.history.v1';
function clean(r:BackupHistoryEntry):BackupHistoryEntry{
 if(!r||!r.jobId||!r.taskId||typeof r.jobId!=='string'||typeof r.taskId!=='string'||typeof r.destination!=='string'||!r.destination||!Number.isSafeInteger(r.startedAt)||!Number.isSafeInteger(r.finishedAt)||r.startedAt<0||r.finishedAt<r.startedAt||r.finishedAt>253402300799999||!['completed','unconfirmed'].includes(r.status))throw Error('Invalid backup history');
 const base={jobId:r.jobId,taskId:r.taskId,startedAt:r.startedAt,finishedAt:r.finishedAt,status:r.status,destination:r.destination};
 if(r.status==='completed'){if(typeof r.rows!=='string'||typeof r.bytes!=='string'||!/^\d+$/.test(r.rows)||!/^\d+$/.test(r.bytes))throw Error('Invalid backup counts');return {...base,rows:r.rows,bytes:r.bytes};}return base;
}
export class BackupHistoryStore{
 constructor(private storage:BackupStorage){}
 list():BackupHistoryEntry[]{const raw=this.storage.getItem(KEY);if(raw===null)return [];const d=JSON.parse(raw);if(d?.version!==1||!Array.isArray(d.entries))throw Error('Invalid backup history format');const entries:BackupHistoryEntry[]=d.entries.map(clean);if(new Set(entries.map(r=>r.jobId)).size!==entries.length)throw Error('Duplicate backup history job');return entries;}
 append(entry:BackupHistoryEntry){const row=clean(entry),entries=this.list();if(entries.some(r=>r.jobId===row.jobId))throw Error('Duplicate backup history job');this.storage.setItem(KEY,JSON.stringify({version:1,entries:[row,...entries].slice(0,1000)}));}
}
export function localBackupHistory(){return new BackupHistoryStore(window.localStorage);}
