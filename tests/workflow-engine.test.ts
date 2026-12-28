import { describe, it, expect } from 'vitest';
import { compileWorkflow, WorkflowRunner, type Workflow } from '../src/features/automation/workflow-engine';
const workflow: Workflow = {id:'demo',tasks:[{id:'b',kind:'export',configurationId:'export1',dependsOn:['a']},{id:'a',kind:'backup',configurationId:'backup1',dependsOn:[]}]};
describe('workflow engine',()=>{
 it('orders dependencies',()=>expect(compileWorkflow(workflow).map(t=>t.id)).toEqual(['a','b']));
 it('rejects cycles',()=>expect(()=>compileWorkflow({...workflow,tasks:workflow.tasks.map(t=>({...t,dependsOn:[t.id==='a'?'b':'a']}))})).toThrow());
 it('stops on uncertain writes',async()=>{const result=await new WorkflowRunner().run(workflow,async()=>{throw Error('private');});expect(result).toEqual({status:'uncertain',tasks:[{id:'a',status:'uncertain'},{id:'b',status:'skipped'}]});});
 it('cancels before next task',async()=>{const controller=new AbortController();const result=await new WorkflowRunner().run(workflow,async()=>{controller.abort();return 'succeeded';},controller.signal);expect(result.status).toBe('cancelled');expect(result.tasks[1].status).toBe('skipped');});
 it('rejects overlap',async()=>{const runner=new WorkflowRunner();let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});const pending=runner.run(workflow,async()=>{await gate;return 'succeeded';});try{await expect(runner.run(workflow,async()=> 'succeeded')).rejects.toThrow('busy');}finally{release();await pending;}});
});
