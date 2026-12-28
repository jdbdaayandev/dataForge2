import {WorkflowStore,type WorkflowStorageAdapter} from './workflow-storage';
import {WorkflowScheduler} from './workflow-scheduler';
import {WorkflowHistory} from './workflow-history';
import {assessWorkflowRecovery} from './workflow-recovery';
export function dashboardServices(storage:WorkflowStorageAdapter){
 const workflows=new WorkflowStore(storage),history=new WorkflowHistory(storage);
 // Configuration only: no timer or native execution adapter is installed.
 const scheduler=new WorkflowScheduler(storage,async()=>{throw Error('Execution disabled.');});
 const snapshot=()=>{const saved=workflows.list(),runs=history.list(),schedules=scheduler.list();const names=new Map(saved.map(w=>[w.workflow.id,w.name]));return {workflows:saved.map(w=>({id:w.workflow.id,name:w.name,tasks:w.workflow.tasks.length})),schedules:schedules.map(s=>({...s,name:names.get(s.workflowId)??'Missing workflow'})),runs:[...runs].sort((a,b)=>b.startedAt-a.startedAt).map(r=>({...r,name:names.get(r.workflowId)??'Missing workflow',recovery:assessWorkflowRecovery(r)}))};};
 function configure(workflowId:string,intervalMinutes:number,enabled:boolean,now=Date.now()){
  const data=snapshot();if(!data.workflows.some(w=>w.id===workflowId))throw Error('Workflow not found.');
  const existing=data.schedules.find(s=>s.workflowId===workflowId);if(existing?.blocked)throw Error('Reconciliation required.');
  if(data.runs.some(r=>r.workflowId===workflowId&&['running','uncertain'].includes(r.status)))throw Error('Unresolved execution.');
  scheduler.save({id:existing?.id??workflowId,workflowId,intervalMinutes,enabled,blocked:false,nextRunAt:now+intervalMinutes*60000});
 }
 return {snapshot,configure};
}
