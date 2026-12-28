import {describe,it,expect,vi} from 'vitest';
import {TaskRegistry,AutomationService,type TaskConfiguration} from '../src/features/automation/task-registry';
import type {Workflow} from '../src/features/automation/workflow-engine';
const workflow:Workflow={id:'w',tasks:[{id:'a',kind:'backup',configurationId:'c',dependsOn:[]},{id:'b',kind:'query',configurationId:'q',dependsOn:['a']}]};
const configs:TaskConfiguration[]=[{id:'c',kind:'backup',connectionId:'local',resourceId:'backup1'},{id:'q',kind:'query',connectionId:'local',resourceId:'query1'}];
describe('task registry',()=>{
 it('preflights every task before executing',async()=>{const r=new TaskRegistry(),fn=vi.fn(async()=> 'succeeded' as const);r.register('backup',fn);await expect(new AutomationService(r).run(workflow,configs)).rejects.toThrow();expect(fn).not.toHaveBeenCalled();});
 it('dispatches in dependency order',async()=>{const r=new TaskRegistry(),seen:string[]=[];r.register('backup',async c=>{seen.push(c.resourceId);return 'succeeded';});r.register('query',async c=>{seen.push(c.resourceId);return 'succeeded';});expect((await new AutomationService(r).run(workflow,configs)).status).toBe('succeeded');expect(seen).toEqual(['backup1','query1']);});
 it('stops on uncertain outcome',async()=>{const r=new TaskRegistry(),fn=vi.fn(async()=> 'succeeded' as const);r.register('backup',async()=>{throw Error('unknown');});r.register('query',fn);expect((await new AutomationService(r).run(workflow,configs)).status).toBe('uncertain');expect(fn).not.toHaveBeenCalled();});
 it('rejects duplicate adapters',()=>{const r=new TaskRegistry();r.register('backup',async()=> 'succeeded');expect(()=>r.register('backup',async()=> 'succeeded')).toThrow();});
});
