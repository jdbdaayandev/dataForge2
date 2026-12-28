import type {BackupHistoryEntry} from './backup-history';
import {validateTask,type ScheduledBackupTask} from './backup-schedule';
export interface BackupExecutionInput {connectionId:string;database:string;tables:string[];destination:string;jobId:string;includeStructure:boolean;includeData:boolean;includeObjects:boolean;compressed:boolean}
export interface BackupExecutionResult {tables:number;bytes:string;destination:string;rows:string}
export function buildBackupInput(task:ScheduledBackupTask,jobId:string,now:number):BackupExecutionInput {
 validateTask(task);
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(jobId))throw Error('Invalid job ID');
 if(!Number.isSafeInteger(now)||now<0||now>253402300799999)throw Error('Invalid execution time');
 if(!(task.includeStructure||task.includeData)||task.includeObjects&&!task.includeStructure)throw Error('Invalid backup contents');
 const dir=task.directory.trim();
 const windows=/^[a-z]:[\\/]/i.test(dir)||/^\\\\[^\\]+\\[^\\]+/.test(dir);
 if(!windows&&!dir.startsWith('/'))throw Error('Backup directory must be absolute');
 if(dir.split(/[\\/]/).some(p=>p==='..'||p==='.'))throw Error('Relative directory segments are not allowed');
 const sep=windows?'\\':'/';
 const name=task.database.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,48)||'database';
 const stamp=new Date(now).toISOString().replace(/[:.]/g,'-');
 const destination=dir.replace(/[\\/]+$/,'')+sep+`hexora-${name}-${stamp}-${jobId}.sql${task.compressed?'.gz':''}`;
 return {connectionId:task.connectionId,database:task.database,tables:[...task.tables],destination,jobId,includeStructure:task.includeStructure,includeData:task.includeData,includeObjects:task.includeObjects,compressed:task.compressed};
}
/** Single-renderer guard. Native backup publishes without replacing existing files. */
export class ScheduledBackupExecutor {
 private active=false;
 get busy():boolean{return this.active;}
 constructor(private readonly execute:(input:BackupExecutionInput)=>Promise<BackupExecutionResult>,private readonly uuid:()=>string=()=>crypto.randomUUID(),private readonly clock:()=>number=Date.now,private readonly record?:(entry:BackupHistoryEntry)=>void){}
 async run(task:ScheduledBackupTask):Promise<BackupExecutionResult>{
  if(this.active)throw Error('A scheduled backup is already running');
  const startedAt=this.clock();
  const input=buildBackupInput(task,this.uuid(),startedAt);
  const record=(entry:BackupHistoryEntry)=>{try{this.record?.(entry);}catch{console.error("Backup history could not be saved");}};
  const base={jobId:input.jobId,taskId:task.id,startedAt,destination:input.destination};
  this.active=true;
  try{const result=await this.execute(input);if(result.destination!==input.destination||result.tables!==input.tables.length||typeof result.rows!=="string"||typeof result.bytes!=="string"||!/^\d+$/.test(result.rows)||!/^\d+$/.test(result.bytes))throw Error("Backup receipt could not be verified");record({...base,finishedAt:Math.max(startedAt,this.clock()),status:"completed",destination:result.destination,rows:result.rows,bytes:result.bytes});return result;}catch(e){record({...base,finishedAt:Math.max(startedAt,this.clock()),status:"unconfirmed"});throw e;}finally{this.active=false;}
 }
}
