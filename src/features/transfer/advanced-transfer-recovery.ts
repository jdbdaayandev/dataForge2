import type {QueueResult,QueueEntry} from './advanced-transfer-queue';
export type RecoveryAction='none'|'review-destination'|'review-partial'|'review-rejected'|'review-cleanup'|'review-input'|'restart-after-review'|'not-started';
export interface RecoveryEntry {id:string;action:RecoveryAction;confirmed:number;rejected:number;unaccounted:number;automaticRetry:false}
/** Advisory only: no checkpoint or retry authorization is inferred from counters. */
export function assessTransferEntry(entry:QueueEntry):RecoveryEntry {
 const r=entry.result;
 const valid=!r||[r.read,r.confirmed,r.invalid,r.batches].every(n=>Number.isSafeInteger(n)&&n>=0)&&r.confirmed+r.invalid<=r.read;
 const confirmed=valid?(r?.confirmed??0):0,rejected=valid?(r?.invalid??0):0;
 const unaccounted=valid?(r?.read??0)-confirmed-rejected:0;
 let action:RecoveryAction;
 if(!valid||r?.uncertain||r?.reason==='receipt')action='review-destination';
 else if(entry.cleanupFailed)action='review-cleanup';
 else if(entry.status==='pending'&&!r&&!entry.adapterFailed)action='not-started';
 else if(entry.adapterFailed||!r)action='review-destination';
 else if(entry.status==='completed'&&r.status==='completed'&&!unaccounted)action=rejected?'review-rejected':'none';
 else if(confirmed>0)action='review-partial';
 else if(r.reason==='validation'||r.reason==='oversized'||rejected)action='review-input';
 else action='restart-after-review';
 return {id:entry.id,action,confirmed,rejected,unaccounted,automaticRetry:false};
}
export function assessTransferRecovery(queue:QueueResult){
 const entries=queue.entries.map(assessTransferEntry);
 return {entries,requiresReview:entries.some(e=>e.action!=='none'&&e.action!=='not-started'),automaticRetry:false as const};
}
