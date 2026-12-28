import {describe,it,expect} from 'vitest';
import {compileWorkflow,WorkflowRunner,type WorkflowTask} from '../src/features/automation/workflow-engine';
const task=(id:string,dependsOn:string[]=[],condition?:WorkflowTask['condition']):WorkflowTask=>({id,kind:'query',configurationId:id,dependsOn,...(condition?{condition}:{})});
describe('workflow conditions',()=>{
 it('skips false branches and runs explicit skipped branch',async()=>{
 const tasks=[task('a'),task('b',['a'],{taskId:'a',status:'skipped'}),task('c',['b'],{taskId:'b',status:'skipped'}),task('d',['b'])];
 const result=await new WorkflowRunner().run({id:'w',tasks},async()=> 'succeeded');
 expect(result.tasks.map(t=>t.status)).toEqual(['succeeded','skipped','succeeded','skipped']);
 });
 it('rejects conditions outside dependencies',()=>expect(()=>compileWorkflow({id:'w',tasks:[task('a'),task('b',[],{taskId:'a',status:'succeeded'})]})).toThrow());
 it('never branches after uncertain execution',async()=>{
 const result=await new WorkflowRunner().run({id:'w',tasks:[task('a'),task('b',['a'],{taskId:'a',status:'skipped'})]},async()=> 'uncertain');
 expect(result.status).toBe('uncertain');expect(result.tasks[1].status).toBe('skipped');
 });
});
