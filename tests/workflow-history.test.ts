import {describe,it,expect} from 'vitest';
import {WorkflowHistory,LoggedAutomation} from '../src/features/automation/workflow-history';
import {TaskRegistry,AutomationService} from '../src/features/automation/task-registry';
function setup(){let raw:string|null=null;return new WorkflowHistory({getItem:()=>raw,setItem:(_,v)=>{raw=v;}});}
describe('workflow history',()=>{
 it('persists outcomes and duration',()=>{const h=setup();h.begin('r','w',100);const r=h.finish('r',{status:'succeeded',tasks:[{id:'t',status:'succeeded'}]},200);expect(r.finishedAt!-r.startedAt).toBe(100);expect(h.list()).toEqual([r]);});
 it('blocks unresolved runs',()=>{const h=setup();h.begin('r','w');expect(()=>h.begin('s','w')).toThrow();expect(()=>h.remove('r')).toThrow();});
 it('retains uncertain records',()=>{const h=setup();h.begin('r','w');h.finish('r',{status:'uncertain',tasks:[]});expect(()=>h.remove('r')).toThrow();});
 it('logs adapter results',async()=>{const h=setup(),registry=new TaskRegistry();registry.register('query',async()=> 'succeeded');const runner=new LoggedAutomation(new AutomationService(registry),h);const r=await runner.run('r',{id:'w',tasks:[{id:'t',kind:'query',configurationId:'c',dependsOn:[]}]},[{id:'c',kind:'query',connectionId:'db',resourceId:'q'}]);expect(r.status).toBe('succeeded');expect(r.tasks).toEqual([{id:'t',status:'succeeded'}]);});
});
