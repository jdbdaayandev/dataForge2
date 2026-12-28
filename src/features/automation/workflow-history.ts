import {compileWorkflow,type Workflow,type WorkflowResult,type TaskResult} from './workflow-engine';
import {AutomationService,type TaskConfiguration} from './task-registry';
import type {WorkflowStorageAdapter} from './workflow-storage';
export interface RunRecord {readonly id:string;readonly workflowId:string;readonly startedAt:number;readonly finishedAt:number|null;readonly status:WorkflowResult['status']|'running';readonly tasks:readonly TaskResult[]}
const KEY='hexora.automation.history.v1', LIMIT=200, MAX=2*1024*1024;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const time=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
function validate(v:RunRecord):RunRecord {
 if(!v||!id(v.id)||!id(v.workflowId)||!time(v.startedAt)||!['running','succeeded','failed','uncertain','cancelled'].includes(v.status)|| (v.status==='running'?v.finishedAt!==null:!time(v.finishedAt)||v.finishedAt<v.startedAt)||!Array.isArray(v.tasks)||v.tasks.length>1000)throw Error('Invalid history record.');
 const seen=new Set<string>();const tasks=Array.from(v.tasks,t=>{if(!t||!id(t.id)||seen.has(t.id)||!['succeeded','failed','uncertain','skipped'].includes(t.status))throw Error('Invalid task history.');seen.add(t.id);return Object.freeze({id:t.id,status:t.status});});
 if ((v.status==='running' && tasks.length!==0) || (v.status==='succeeded' && (!tasks.length || tasks.some(t=>t.status==='failed'||t.status==='uncertain'))) || (v.status!=='uncertain' && tasks.some(t=>t.status==='uncertain'))) throw Error('Inconsistent history outcome.');
 return Object.freeze({id:v.id,workflowId:v.workflowId,startedAt:v.startedAt,finishedAt:v.finishedAt,status:v.status,tasks:Object.freeze(tasks)});
}
/** Single-window store. Never evict unresolved runs or silently overwrite corrupt history. */
export class WorkflowHistory {
 constructor(private readonly storage:WorkflowStorageAdapter){}
 list():readonly RunRecord[]{const raw=this.storage.getItem(KEY);if(raw===null)return [];if(raw.length>MAX)throw Error('History too large.');const data:unknown=JSON.parse(raw);if(!Array.isArray(data)||data.length>LIMIT)throw Error('Invalid history.');const rows=data.map(validate);if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate run.');return Object.freeze(rows);}
 private write(rows:readonly RunRecord[]){const raw=JSON.stringify(rows);if(rows.length>LIMIT||raw.length>MAX)throw Error('History capacity exceeded.');this.storage.setItem(KEY,raw);}
 begin(runId:string,workflowId:string,now=Date.now()){const rows=this.list();if(rows.some(r=>r.id===runId||r.status==='running'||(r.workflowId===workflowId&&r.status==='uncertain')))throw Error('Duplicate or unresolved run.');const record=validate({id:runId,workflowId,startedAt:now,finishedAt:null,status:'running',tasks:[]});this.write([...rows,record]);}
 finish(runId:string,result:WorkflowResult,now=Date.now()){const rows=this.list(),r=rows.find(x=>x.id===runId);if(!r||r.status!=='running'||!['succeeded','failed','uncertain','cancelled'].includes(result.status))throw Error('Run cannot be finalized.');const record=validate({...r,status:result.status,finishedAt:Math.max(now,r.startedAt),tasks:result.tasks});this.write(rows.map(x=>x.id===runId?record:x));return record;}
 remove(runId:string){const rows=this.list(),r=rows.find(x=>x.id===runId);if(!r)return false;if(r.status==='running'||r.status==='uncertain')throw Error('Unresolved run cannot be deleted.');this.write(rows.filter(x=>x.id!==runId));return true;}
}
/** Persist a run marker before invoking any adapter. A failed final write leaves an unresolved marker. */
export class LoggedAutomation {
 private busy=false;
 constructor(private readonly service:AutomationService,private readonly history:WorkflowHistory){}
 async run(runId:string,workflow:Workflow,configs:readonly TaskConfiguration[],signal?:AbortSignal){
  if(this.busy)throw Error('Automation busy.');compileWorkflow(workflow);this.busy=true;
  try{this.history.begin(runId,workflow.id);let result:WorkflowResult;try{result=await this.service.run(workflow,configs,signal);}catch{result={status:'uncertain',tasks:[]};}return this.history.finish(runId,result);}finally{this.busy=false;}
 }
}
