import {compileWorkflow,type TaskKind,type TaskCondition} from './workflow-engine';
import {validateSavedWorkflow,type SavedWorkflow} from './workflow-storage';
export function addDesignerTask(draft:SavedWorkflow,id:string,kind:TaskKind,connectionId:string,resourceId:string,dependsOn:readonly string[],condition?:TaskCondition):SavedWorkflow {
 return validateSavedWorkflow({...draft,workflow:{...draft.workflow,tasks:[...draft.workflow.tasks,{id,kind,configurationId:id,dependsOn,...(condition?{condition}:{})}]},configurations:[...draft.configurations,{id,kind,connectionId,resourceId}]});
}
export function removeDesignerTask(draft:SavedWorkflow,id:string):SavedWorkflow {
 if(draft.workflow.tasks.some(t=>t.dependsOn.includes(id)))throw Error('Remove dependent tasks first.');
 const tasks=draft.workflow.tasks.filter(t=>t.id!==id);const used=new Set(tasks.map(t=>t.configurationId));
 const next={...draft,workflow:{...draft.workflow,tasks},configurations:draft.configurations.filter(c=>used.has(c.id))};
 return tasks.length?validateSavedWorkflow(next):next;
}
export function designerOrder(draft:SavedWorkflow){return draft.workflow.tasks.length?compileWorkflow(draft.workflow):[];}
