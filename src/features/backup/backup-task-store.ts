import {validateTask,nextBackupRun,type ScheduledBackupTask,type BackupSchedule} from './backup-schedule';
export interface BackupStorage {getItem(key:string):string|null;setItem(key:string,value:string):void}
export interface StoredBackupTask {task:ScheduledBackupTask;nextRun:number}
const KEY='hexora.backup.tasks.v1';
function clock(n:number){if(!Number.isSafeInteger(n)||n<0||n>8640000000000000)throw Error('Invalid timestamp');return n;}
/** Explicit allowlist: never serialize connection credentials or arbitrary extra fields. */
function clean(t:ScheduledBackupTask):ScheduledBackupTask {
 validateTask(t);const s=t.schedule;const schedule:BackupSchedule=s.kind==='interval'?{kind:s.kind,minutes:s.minutes,anchorMs:s.anchorMs}:s.kind==='weekly'?{kind:s.kind,weekday:s.weekday,hour:s.hour,minute:s.minute}:{kind:s.kind,hour:s.hour,minute:s.minute};
 return {id:t.id,name:t.name,enabled:t.enabled,connectionId:t.connectionId,database:t.database,tables:[...t.tables],directory:t.directory,includeStructure:t.includeStructure,includeData:t.includeData,includeObjects:t.includeObjects,compressed:t.compressed,schedule};
}
/** Single renderer storage. Invalid data fails closed; no automatic reset or overwrite. */
export class BackupTaskStore {
 constructor(private readonly storage:BackupStorage){}
 list():StoredBackupTask[]{const raw=this.storage.getItem(KEY);if(raw===null)return [];const doc=JSON.parse(raw);if(doc?.version!==1||!Array.isArray(doc.tasks))throw Error('Unsupported backup task storage');const ids=new Set<string>();return doc.tasks.map((r:StoredBackupTask)=>{const task=clean(r.task);if(ids.has(task.id))throw Error('Duplicate task ID');ids.add(task.id);return {task,nextRun:clock(r.nextRun)};});}
 private save(rows:StoredBackupTask[]){this.storage.setItem(KEY,JSON.stringify({version:1,tasks:rows}));}
 upsert(task:ScheduledBackupTask,now=Date.now()):StoredBackupTask {const t=clean(task);clock(now);const rows=this.list();const i=rows.findIndex(r=>r.task.id===t.id);const old=rows[i];const nextRun=old&&old.task.enabled===t.enabled&&JSON.stringify(old.task.schedule)===JSON.stringify(t.schedule)?old.nextRun:nextBackupRun(t.schedule,now);const row={task:t,nextRun};if(i<0)rows.push(row);else rows[i]=row;this.save(rows);return row;}
 remove(id:string):boolean {const rows=this.list();const filtered=rows.filter(r=>r.task.id!==id);if(filtered.length===rows.length)return false;this.save(filtered);return true;}
 /** Advance only after a confirmed occurrence; reject stale completion callbacks. */
 advance(id:string,expectedDue:number,finishedAt=Date.now()):StoredBackupTask {clock(expectedDue);clock(finishedAt);const rows=this.list();const row=rows.find(r=>r.task.id===id);if(!row||!row.task.enabled||row.nextRun!==expectedDue||finishedAt<expectedDue)throw Error('Stale or invalid backup completion');row.nextRun=nextBackupRun(row.task.schedule,finishedAt);this.save(rows);return row;}
}
export function localBackupTaskStore():BackupTaskStore{return new BackupTaskStore(window.localStorage);}
