import {compileWorkflow, WorkflowRunner, type Workflow, type WorkflowTask, type TaskKind, type TaskOutcome, type TaskResult} from './workflow-engine';

export interface TaskConfiguration { readonly id:string; readonly kind:TaskKind; readonly connectionId:string; readonly resourceId:string }
export type TaskAdapter = (configuration:Readonly<TaskConfiguration>, signal?:AbortSignal)=>Promise<TaskOutcome>;
const kinds:readonly TaskKind[]=['query','backup','export','anonymize'];
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);

/** Only references are stored here; credentials and SQL remain in trusted resource stores. */
export class TaskRegistry {
  private readonly adapters=new Map<TaskKind,TaskAdapter>();
  register(kind:TaskKind,adapter:TaskAdapter):void {
    if(!kinds.includes(kind)||typeof adapter!=='function'||this.adapters.has(kind))throw Error('Invalid or duplicate adapter.');
    this.adapters.set(kind,adapter);
  }
  prepare(workflow:Workflow,configurations:readonly TaskConfiguration[]) {
    const ordered=compileWorkflow(workflow);
    if(!Array.isArray(configurations)||configurations.length>10000)throw Error('Invalid configuration inventory.');
    const configs=new Map<string,Readonly<TaskConfiguration>>();
    for(const c of configurations){
      if(!c||!validId(c.id)||!validId(c.connectionId)||!validId(c.resourceId)||!kinds.includes(c.kind)||configs.has(c.id))throw Error('Invalid task configuration.');
      configs.set(c.id,Object.freeze({id:c.id,kind:c.kind,connectionId:c.connectionId,resourceId:c.resourceId}));
    }
    const prepared=new Map<string,{task:WorkflowTask;config:Readonly<TaskConfiguration>;adapter:TaskAdapter}>();
    for(const task of ordered){
      const config=configs.get(task.configurationId),adapter=this.adapters.get(task.kind);
      if(!config||config.kind!==task.kind||!adapter)throw Error('Missing or incompatible task configuration or adapter.');
      prepared.set(task.id,{task,config,adapter});
    }
    const snapshot=Object.freeze({id:workflow.id,tasks:ordered});
    const execute=async(task:WorkflowTask,signal?:AbortSignal):Promise<TaskOutcome>=>{
      const p=prepared.get(task.id);
      if(!p||p.task.kind!==task.kind||p.task.configurationId!==task.configurationId||signal?.aborted)return 'failed';
      try{const result=await p.adapter(p.config,signal);return result==='succeeded'||result==='failed'?result:'uncertain';}catch{return 'uncertain';}
    };
    return {workflow:snapshot,execute};
  }
}
/** A single service owns a runner; all tasks are preflighted before execution. */
export class AutomationService {
  private readonly runner=new WorkflowRunner();
  constructor(private readonly registry:TaskRegistry){}
  async run(workflow:Workflow,configs:readonly TaskConfiguration[],signal?:AbortSignal,onProgress?:(result:TaskResult)=>void){
    const prepared=this.registry.prepare(workflow,configs);
    return this.runner.run(prepared.workflow,prepared.execute,signal,onProgress);
  }
}
