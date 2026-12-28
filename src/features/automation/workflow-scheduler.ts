import type {WorkflowResult} from './workflow-engine';
export interface WorkflowSchedule { readonly id:string; readonly workflowId:string; readonly enabled:boolean; readonly intervalMinutes:number; readonly nextRunAt:number; readonly blocked:boolean }
export interface ScheduleStore {getItem(key:string):string|null;setItem(key:string,value:string):void}
const KEY='hexora.automation.schedules.v1';
const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const time=(v:number)=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
function validate(s:WorkflowSchedule):WorkflowSchedule {
 if(!s||!id(s.id)||!id(s.workflowId)||typeof s.enabled!=='boolean'||typeof s.blocked!=='boolean'||!Number.isInteger(s.intervalMinutes)||s.intervalMinutes<1||s.intervalMinutes>525600||!time(s.nextRunAt))throw Error('Invalid schedule.');
 return Object.freeze({id:s.id,workflowId:s.workflowId,enabled:s.enabled,intervalMinutes:s.intervalMinutes,nextRunAt:s.nextRunAt,blocked:s.blocked});
}
export class WorkflowScheduler {
 private busy=false;
 constructor(private readonly store:ScheduleStore,private readonly execute:(workflowId:string)=>Promise<WorkflowResult>,private readonly graceMs=30000){if(!Number.isInteger(graceMs)||graceMs<0||graceMs>=60000)throw Error('Invalid grace period.');}
 list():readonly WorkflowSchedule[]{const raw=this.store.getItem(KEY);if(raw===null)return [];if(raw.length>262144)throw Error('Schedule storage too large.');const rows:unknown=JSON.parse(raw);if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid schedule storage.');const result=rows.map(validate);if(new Set(result.map(s=>s.id)).size!==result.length||new Set(result.map(s=>s.workflowId)).size!==result.length)throw Error('Duplicate schedule.');return Object.freeze(result);}
 private write(rows:readonly WorkflowSchedule[]){this.store.setItem(KEY,JSON.stringify(rows));}
 save(schedule:WorkflowSchedule){if(this.busy)throw Error('Scheduler busy.');const s=validate(schedule),rows=this.list();if(rows.some(r=>r.workflowId===s.workflowId&&r.id!==s.id))throw Error('Workflow already scheduled.');if(rows.some(r=>r.id===s.id&&r.blocked&&(!s.blocked||r.workflowId!==s.workflowId)))throw Error('Explicit recovery required.');const next=[...rows.filter(r=>r.id!==s.id),s];if(next.length>100)throw Error('Schedule limit.');this.write(next);}
 /** Operator must reconcile previous effects before explicitly unblocking. */
 unblock(scheduleId:string,nextRunAt:number){if(this.busy||!time(nextRunAt))throw Error('Invalid recovery.');const rows=this.list();if(!rows.some(s=>s.id===scheduleId&&s.blocked))throw Error('Blocked schedule not found.');this.write(rows.map(s=>s.id===scheduleId?validate({...s,blocked:false,nextRunAt}):s));}
 async tick(now=Date.now()):Promise<'idle'|'busy'|'missed'|'succeeded'|'blocked'>{
  if(!time(now))throw Error('Invalid clock.');if(this.busy)return 'busy';this.busy=true;
  try{
   const rows=this.list(),s=rows.filter(r=>r.enabled&&!r.blocked&&r.nextRunAt<=now).sort((a,b)=>a.nextRunAt-b.nextRunAt)[0];if(!s)return 'idle';
   const interval=s.intervalMinutes*60000,nextRunAt=s.nextRunAt+(Math.floor((now-s.nextRunAt)/interval)+1)*interval;
   const replace=(next:WorkflowSchedule)=>this.write(rows.map(r=>r.id===s.id?validate(next):r));
   if(now-s.nextRunAt>this.graceMs){replace({...s,nextRunAt});return 'missed';}
   // Persist a blocked claim before execution. Crash or storage failure leaves it blocked.
   replace({...s,nextRunAt,blocked:true});
   let result:WorkflowResult;try{result=await this.execute(s.workflowId);}catch{return 'blocked';}
   if(result?.status!=='succeeded')return 'blocked';
   replace({...s,nextRunAt,blocked:false});return 'succeeded';
  }finally{this.busy=false;}
 }
}
