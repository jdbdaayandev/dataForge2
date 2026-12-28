import {describe,it,expect} from 'vitest';
import {WorkflowRunner,compileWorkflow,type Workflow} from '../src/features/automation/workflow-engine';
import {WorkflowHistory} from '../src/features/automation/workflow-history';
import {WorkflowScheduler} from '../src/features/automation/workflow-scheduler';
const workflow:Workflow={id:'w',tasks:[{id:'t',kind:'query',configurationId:'c',dependsOn:[]}]};
function store(){const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};}
describe('workflow hardening',()=>{
 it('rejects sparse dependencies',()=>expect(()=>compileWorkflow({...workflow,tasks:[{...workflow.tasks[0],dependsOn:Array(1)}]})).toThrow());
 it('records cancellation after final committed task',async()=>{const c=new AbortController();const r=await new WorkflowRunner().run(workflow,async()=>{c.abort();return 'succeeded';},c.signal);expect(r.status).toBe('cancelled');expect(r.tasks[0].status).toBe('succeeded');});
 it('rejects contradictory successful history',()=>{const h=new WorkflowHistory(store());h.begin('r','w',1);expect(()=>h.finish('r',{status:'succeeded',tasks:[{id:'t',status:'uncertain'}]},2)).toThrow();expect(h.list()[0].status).toBe('running');});
 it('prevents repurposing a blocked schedule',()=>{const s=new WorkflowScheduler(store(),async()=>({status:'uncertain',tasks:[]}));const row={id:'s',workflowId:'w',enabled:true,blocked:true,intervalMinutes:1,nextRunAt:0};s.save(row);expect(()=>s.save({...row,workflowId:'other'})).toThrow();});
});
