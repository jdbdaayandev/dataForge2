export type TaskKind = 'query' | 'backup' | 'export' | 'anonymize';
export interface TaskCondition { readonly taskId:string; readonly status: 'succeeded' | 'skipped' }
export interface WorkflowTask { readonly condition?: TaskCondition; readonly id: string; readonly kind: TaskKind; readonly configurationId: string; readonly dependsOn: readonly string[] }
export interface Workflow { readonly id: string; readonly tasks: readonly WorkflowTask[] }
export type TaskOutcome = 'succeeded' | 'failed' | 'uncertain';
export interface TaskResult { readonly id: string; readonly status: TaskOutcome | 'skipped' }
export interface WorkflowResult { readonly status: TaskOutcome | 'cancelled'; readonly tasks: readonly TaskResult[] }
export type TaskExecutor = (task: WorkflowTask, signal?: AbortSignal) => Promise<TaskOutcome>;
const kinds = new Set(['query','backup','export','anonymize']);
const validId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
/** Validate and snapshot a workflow before any adapter is invoked. */
export function compileWorkflow(workflow: Workflow): readonly WorkflowTask[] {
  if (!workflow || !validId(workflow.id) || !Array.isArray(workflow.tasks) || workflow.tasks.length < 1 || workflow.tasks.length > 1000) throw Error('Invalid workflow.');
  const tasks = new Map<string, WorkflowTask>();
  for (const task of workflow.tasks as readonly WorkflowTask[]) {
    if (!task || !validId(task.id) || tasks.has(task.id) || !kinds.has(task.kind) || !validId(task.configurationId) || !Array.isArray(task.dependsOn) || task.dependsOn.length > 1000 || !Array.from(task.dependsOn).every(validId) || new Set(task.dependsOn).size !== task.dependsOn.length) throw Error('Invalid task.');
    const c=task.condition;
    if(c!==undefined && (!c || Object.keys(c).length!==2 || !task.dependsOn.includes(c.taskId) || !['succeeded','skipped'].includes(c.status))) throw Error('Invalid task condition.');
    tasks.set(task.id, Object.freeze({...(c===undefined?{}:{condition:Object.freeze({taskId:c.taskId,status:c.status})}),id:task.id, kind:task.kind, configurationId:task.configurationId, dependsOn:Object.freeze([...task.dependsOn])}));
  }
  const degree = new Map<string,number>();
  const children = new Map<string,string[]>();
  for (const task of tasks.values()) {
    degree.set(task.id,task.dependsOn.length);
    for (const parent of task.dependsOn) {
      if (!tasks.has(parent) || parent === task.id) throw Error('Invalid dependency.');
      const list = children.get(parent) ?? []; list.push(task.id); children.set(parent,list);
    }
  }
  const ready = [...tasks.keys()].filter(id => degree.get(id) === 0);
  const ordered: WorkflowTask[] = [];
  for (let i=0;i<ready.length;i++) {
    const id=ready[i]; ordered.push(tasks.get(id)!);
    for (const child of children.get(id) ?? []) { const n=degree.get(child)!-1; degree.set(child,n); if(n===0) ready.push(child); }
  }
  if (ordered.length !== tasks.size) throw Error('Cyclic dependency.');
  return Object.freeze(ordered);
}
/** One runner prevents overlapping executions within its own instance. No automatic retries. */
export class WorkflowRunner {
  private running = false;
  async run(workflow: Workflow, execute: TaskExecutor, signal?: AbortSignal, onProgress?: (result: TaskResult) => void): Promise<WorkflowResult> {
    if (this.running) throw Error('Workflow runner is busy.');
    const ordered = compileWorkflow(workflow);
    this.running = true;
    const results: TaskResult[] = [];
    const outcomes = new Map<string,TaskResult['status']>();
    let status: WorkflowResult['status'] = 'succeeded';
    try {
      for (const task of ordered) {
        if (status === 'succeeded' && signal?.aborted) status = 'cancelled';
        let outcome: TaskResult['status'] = 'skipped';
        const conditionMet = task.condition ? outcomes.get(task.condition.taskId) === task.condition.status : true;
        const dependenciesMet = task.dependsOn.every(id => id === task.condition?.taskId || outcomes.get(id) === 'succeeded');
        if (status === 'succeeded' && conditionMet && dependenciesMet) {
          try { const value = await execute(task, signal); outcome = value === 'succeeded' || value === 'failed' ? value : 'uncertain'; }
          catch { outcome = 'uncertain'; }
          if (outcome !== 'succeeded') status = outcome;
          else if (signal?.aborted) status = 'cancelled';
        }
        const result = Object.freeze({id:task.id,status:outcome}); results.push(result); outcomes.set(task.id,outcome);
        try { onProgress?.(result); } catch { /* observers cannot change execution */ }
      }
      return Object.freeze({status,tasks:Object.freeze(results)});
    } finally { this.running = false; }
  }
}
