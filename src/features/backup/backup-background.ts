import {dueBackups} from './backup-schedule';
import type {BackupTaskStore} from './backup-task-store';
import type {ScheduledBackupExecutor} from './backup-execution';
export type BackgroundEvent={taskId:string;status:'completed'|'failed';message:string};
/** Single renderer, one occurrence per tick. Claim before writing to avoid retrying uncertain outcomes. */
export class BackupBackgroundScheduler {
 private ticking=false;
 constructor(private store:BackupTaskStore,private executor:ScheduledBackupExecutor,private report:(event:BackgroundEvent)=>void=()=>{},private clock:()=>number=Date.now){}
 async tick():Promise<void>{
  if(this.ticking||this.executor.busy)return;
  this.ticking=true;
  try{
   const now=this.clock(),rows=this.store.list();
   const due=dueBackups(rows.map(r=>r.task),new Map(rows.map(r=>[r.task.id,r.nextRun])),now,new Set())[0];
   if(!due)return;
   const row=rows.find(r=>r.task.id===due.taskId)!;
   // Persist the next occurrence before invoking native I/O. A crash may skip this run, never auto-retry it.
   this.store.advance(row.task.id,due.dueAt,now);
   let event:BackgroundEvent;
   try{const result=await this.executor.run(row.task);event={taskId:row.task.id,status:'completed',message:"Scheduled backup completed"};}
   catch(e){event={taskId:row.task.id,status:'failed',message:"Backup outcome unconfirmed"};}
   this.report(event);
  }finally{this.ticking=false;}
 }
}
