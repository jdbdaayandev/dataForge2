import {describe,it,expect} from 'vitest';
import {assessWorkflowRecovery} from '../src/features/automation/workflow-recovery';
import {WorkflowHistory,type RunRecord} from '../src/features/automation/workflow-history';
const run:RunRecord={id:'r',workflowId:'w',startedAt:1,finishedAt:2,status:'uncertain',tasks:[{id:'a',status:'succeeded'},{id:'b',status:'uncertain'}]};
describe('workflow recovery',()=>{
 it('identifies confirmed and uncertain tasks',()=>expect(assessWorkflowRecovery(run)).toEqual({action:'reconcile-effects',confirmedTasks:['a'],uncertainTasks:['b'],automaticRetry:false}));
 it('requires inspection after interruption',()=>expect(assessWorkflowRecovery({...run,status:'running',finishedAt:null,tasks:[]}).action).toBe('inspect-interrupted'));
 it('never recommends replay after failure',()=>expect(assessWorkflowRecovery({...run,status:'failed',tasks:[]}).automaticRetry).toBe(false));
 it('blocks repeat runs after uncertainty',()=>{const m=new Map<string,string>();const h=new WorkflowHistory({getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,v);}});h.begin('r','w',1);h.finish('r',{status:'uncertain',tasks:[]},2);expect(()=>h.begin('r2','w',3)).toThrow();});
});
