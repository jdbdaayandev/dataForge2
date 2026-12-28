import type {RunRecord} from './workflow-history';
export interface RecoveryAssessment {
 readonly action:'none'|'inspect-interrupted'|'reconcile-effects'|'review-partial';
 readonly confirmedTasks:readonly string[];
 readonly uncertainTasks:readonly string[];
 readonly automaticRetry:false;
}
/** Advisory only: never infer rollback or safe replay from a failed task. */
export function assessWorkflowRecovery(run:RunRecord):RecoveryAssessment {
 const confirmedTasks=Object.freeze(run.tasks.filter(t=>t.status==='succeeded').map(t=>t.id));
 const uncertainTasks=Object.freeze(run.tasks.filter(t=>t.status==='uncertain').map(t=>t.id));
 const action=run.status==='running'?'inspect-interrupted':run.status==='uncertain'||uncertainTasks.length?'reconcile-effects':run.status==='failed'||run.status==='cancelled'?'review-partial':'none';
 return Object.freeze({action,confirmedTasks,uncertainTasks,automaticRetry:false});
}
