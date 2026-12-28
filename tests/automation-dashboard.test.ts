import {describe,it,expect} from 'vitest';
import {dashboardServices} from '../src/features/automation/automation-dashboard';
import {WorkflowStore} from '../src/features/automation/workflow-storage';
import {WorkflowHistory} from '../src/features/automation/workflow-history';
function fixture(){const m=new Map<string,string>();const storage={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};new WorkflowStore(storage).save({version:1,name:'Daily',workflow:{id:'daily',tasks:[{id:'backup',kind:'backup',configurationId:'cfg',dependsOn:[]}]},configurations:[{id:'cfg',kind:'backup',connectionId:'local',resourceId:'backup1'}]});return {storage,d:dashboardServices(storage)};}
describe('automation dashboard',()=>{
 it('persists schedule configuration',()=>{const {d}=fixture();d.configure('daily',60,false,0);expect(d.snapshot().schedules[0].nextRunAt).toBe(3600000);});
 it('rejects missing workflow',()=>{expect(()=>fixture().d.configure('missing',60,false)).toThrow();});
 it('blocks unresolved runs',()=>{const {d,storage}=fixture();new WorkflowHistory(storage).begin('run','daily',0);expect(()=>d.configure('daily',60,true)).toThrow();expect(d.snapshot().runs[0].recovery.action).toBe('inspect-interrupted');});
});
