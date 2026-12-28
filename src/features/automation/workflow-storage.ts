import {compileWorkflow,type Workflow,type WorkflowTask} from './workflow-engine';
import type {TaskConfiguration} from './task-registry';
export interface SavedWorkflow {readonly version:1; readonly name:string; readonly workflow:Workflow; readonly configurations:readonly TaskConfiguration[]}
export interface WorkflowStorageAdapter {getItem(key:string):string|null;setItem(key:string,value:string):void}
const KEY='hexora.automation.workflows.v1', MAX=2*1024*1024;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function exact(value:unknown,keys:string[]):void {if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(value,k)))throw Error('Invalid workflow fields.');}
export function validateSavedWorkflow(value:unknown):SavedWorkflow {
 exact(value,['version','name','workflow','configurations']); const v=value as SavedWorkflow;
 if(v.version!==1||typeof v.name!=='string'||!v.name.trim()||v.name.length>120||/[\x00-\x1f\x7f]/.test(v.name))throw Error('Invalid workflow name or version.');
 exact(v.workflow,['id','tasks']); const tasks=compileWorkflow(v.workflow);
 for(const t of v.workflow.tasks)exact(t,['id','kind','configurationId','dependsOn',...(Object.prototype.hasOwnProperty.call(t,'condition')?['condition']:[])]);
 if(!Array.isArray(v.configurations)||v.configurations.length>1000)throw Error('Invalid configurations.');
 const configs=new Map<string,TaskConfiguration>();
 for(const c of v.configurations){exact(c,['id','kind','connectionId','resourceId']);if(!id(c.id)||!id(c.connectionId)||!id(c.resourceId)||!['query','backup','export','anonymize'].includes(c.kind)||configs.has(c.id))throw Error('Invalid configuration.');configs.set(c.id,Object.freeze({id:c.id,kind:c.kind,connectionId:c.connectionId,resourceId:c.resourceId}));}
 const used=new Set<string>();for(const t of tasks){if(configs.get(t.configurationId)?.kind!==t.kind)throw Error('Missing or incompatible configuration.');used.add(t.configurationId);}
 if(used.size!==configs.size)throw Error('Unused configuration.');
 // Preserve authored ordering rather than changing the order of independent tasks.
 const byId=new Map<string,WorkflowTask>(tasks.map(t=>[t.id,t]));
 return Object.freeze({version:1,name:v.name.trim(),workflow:Object.freeze({id:v.workflow.id,tasks:Object.freeze(v.workflow.tasks.map(t=>byId.get(t.id)!))}),configurations:Object.freeze([...configs.values()])});
}
export function exportWorkflow(value:SavedWorkflow):string {const raw=JSON.stringify(validateSavedWorkflow(value));if(raw.length>MAX)throw Error('Workflow too large.');return raw;}
export function importWorkflow(raw:string):SavedWorkflow {if(typeof raw!=='string'||raw.length>MAX)throw Error('Workflow too large.');return validateSavedWorkflow(JSON.parse(raw));}
/** Single-window storage. Never silently replace corrupt storage or existing IDs. */
export class WorkflowStore {
 constructor(private readonly storage:WorkflowStorageAdapter){}
 list():readonly SavedWorkflow[]{const raw=this.storage.getItem(KEY);if(raw===null)return Object.freeze([]);if(raw.length>MAX)throw Error('Workflow storage too large.');const parsed:unknown=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.length>100)throw Error('Invalid workflow storage.');const values=parsed.map(validateSavedWorkflow);if(new Set(values.map(v=>v.workflow.id)).size!==values.length)throw Error('Duplicate stored workflow.');return Object.freeze(values);}
 private write(values:readonly SavedWorkflow[]):void {const raw=JSON.stringify(values);if(values.length>100||raw.length>MAX)throw Error('Workflow storage limit exceeded.');this.storage.setItem(KEY,raw);}
 save(value:SavedWorkflow,replace=false):SavedWorkflow {const next=validateSavedWorkflow(value),all=this.list(),exists=all.some(v=>v.workflow.id===next.workflow.id);if(exists&&!replace)throw Error('Workflow already exists.');if(!exists&&replace)throw Error('Workflow not found.');this.write(exists?all.map(v=>v.workflow.id===next.workflow.id?next:v):[...all,next]);return next;}
 remove(workflowId:string):boolean {const all=this.list(),next=all.filter(v=>v.workflow.id!==workflowId);if(next.length===all.length)return false;this.write(next);return true;}
 duplicate(sourceId:string,newId:string,name:string):SavedWorkflow {const source=this.list().find(v=>v.workflow.id===sourceId);if(!source)throw Error('Workflow not found.');return this.save({...source,name,workflow:{...source.workflow,id:newId}});}
}
