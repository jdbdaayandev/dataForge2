import {describe,it,expect} from 'vitest';
import {WorkflowStore,exportWorkflow,importWorkflow,type SavedWorkflow} from '../src/features/automation/workflow-storage';
const sample:SavedWorkflow={version:1,name:'Daily backup',workflow:{id:'daily',tasks:[{id:'backup',kind:'backup',configurationId:'cfg',dependsOn:[]}]},configurations:[{id:'cfg',kind:'backup',connectionId:'local',resourceId:'backup1'}]};
function fixture(){let raw:string|null=null;return {store:new WorkflowStore({getItem:()=>raw,setItem:(_,v)=>{raw=v;}}),corrupt:()=>{raw='invalid';}};}
describe('workflow storage',()=>{
 it('round trips configuration',()=>expect(importWorkflow(exportWorkflow(sample))).toEqual(sample));
 it('persists and duplicates',()=>{const {store}=fixture();store.save(sample);store.duplicate('daily','copy','Copy');expect(store.list()).toHaveLength(2);expect(store.remove('copy')).toBe(true);});
 it('requires explicit replacement',()=>{const {store}=fixture();store.save(sample);expect(()=>store.save(sample)).toThrow();store.save({...sample,name:'Updated'},true);expect(store.list()[0].name).toBe('Updated');});
 it('rejects secret fields and missing references',()=>{expect(()=>importWorkflow(JSON.stringify({...sample,password:'secret'}))).toThrow();expect(()=>exportWorkflow({...sample,configurations:[]})).toThrow();});
 it('does not overwrite corrupt storage',()=>{const {store,corrupt}=fixture();corrupt();expect(()=>store.save(sample)).toThrow();expect(()=>store.list()).toThrow();});
});
