/** Fixed UTC schedules. No database writes or filesystem access in this module. */
export type BackupSchedule = {kind:'daily';hour:number;minute:number}|{kind:'weekly';weekday:number;hour:number;minute:number}|{kind:'interval';minutes:number;anchorMs:number};
export interface ScheduledBackupTask {id:string;name:string;enabled:boolean;connectionId:string;database:string;tables:string[];directory:string;includeStructure:boolean;includeData:boolean;includeObjects:boolean;compressed:boolean;schedule:BackupSchedule}
const integer=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max;
const nonempty=(s:string)=>typeof s==='string'&&s.trim().length>0&&!/[\x00-\x1f\x7f]/.test(s);
export function validateSchedule(s:BackupSchedule):void {
 if(s.kind==='interval'){if(!integer(s.minutes,5,525600)||!integer(s.anchorMs,0,8640000000000000))throw Error('Invalid interval');return;}
 if(s.kind!=='daily'&&s.kind!=='weekly')throw Error('Unknown schedule');
 if(!integer(s.hour,0,23)||!integer(s.minute,0,59)||(s.kind==='weekly'&&!integer(s.weekday,0,6)))throw Error('Invalid UTC schedule');
}
export function validateTask(t:ScheduledBackupTask):void {
 for(const v of [t.id,t.name,t.connectionId,t.database,t.directory])if(!nonempty(v))throw Error('Missing or invalid task field');
 if(!Array.isArray(t.tables)||!t.tables.length||t.tables.some(v=>!nonempty(v))||new Set(t.tables).size!==t.tables.length)throw Error('Invalid table selection');
 for(const v of [t.enabled,t.includeStructure,t.includeData,t.includeObjects,t.compressed])if(typeof v!=='boolean')throw Error('Invalid task flag');
 if((!t.includeStructure&&!t.includeData)||(t.includeObjects&&!t.includeStructure))throw Error('Select backup contents');
 validateSchedule(t.schedule);
}
/** First occurrence strictly after the supplied instant. Weekday 0 = Sunday. */
export function nextBackupRun(s:BackupSchedule,afterMs:number):number {
 validateSchedule(s);if(!integer(afterMs,0,8640000000000000))throw Error('Invalid clock');
 let result:number;
 if(s.kind==='interval'){const step=s.minutes*60000;result=s.anchorMs+Math.max(0,Math.floor((afterMs-s.anchorMs)/step)+1)*step;}
 else {const d=new Date(afterMs);d.setUTCHours(s.hour,s.minute,0,0);if(s.kind==='weekly')d.setUTCDate(d.getUTCDate()+(s.weekday-d.getUTCDay()+7)%7);if(d.getTime()<=afterMs)d.setUTCDate(d.getUTCDate()+(s.kind==='weekly'?7:1));result=d.getTime();}
 if(!integer(result,0,8640000000000000)||result<=afterMs)throw Error('Schedule exceeds clock range');return result;
}
export interface DueBackup {taskId:string;dueAt:number}
/** One outstanding occurrence per task; missed runs are coalesced by the caller after completion. */
export function dueBackups(tasks:readonly ScheduledBackupTask[],nextRuns:ReadonlyMap<string,number>,now:number,running:ReadonlySet<string>):DueBackup[]{
 if(!integer(now,0,8640000000000000))throw Error('Invalid clock');const seen=new Set<string>();const result:DueBackup[]=[];
 for(const task of tasks){validateTask(task);if(seen.has(task.id))throw Error('Duplicate task ID');seen.add(task.id);const due=nextRuns.get(task.id);if(task.enabled&&!running.has(task.id)&&due!==undefined){if(!integer(due,0,8640000000000000))throw Error('Invalid due time');if(due<=now)result.push({taskId:task.id,dueAt:due});}}
 return result.sort((a,b)=>a.dueAt-b.dueAt||a.taskId.localeCompare(b.taskId));
}
/** In-process guard only. Persistent leases and native execution are later phases. */
export class BackupRunGuard {private active=new Set<string>();async run<T>(task:ScheduledBackupTask,execute:()=>Promise<T>):Promise<T>{validateTask(task);if(!task.enabled)throw Error('Task disabled');if(this.active.has(task.id))throw Error('Task already running');this.active.add(task.id);try{return await execute();}finally{this.active.delete(task.id);}}}
