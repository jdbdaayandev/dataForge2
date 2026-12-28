import {createAdvancedTransferPlan,type AdvancedTransferPlan} from './advanced-transfer-plan';
import {streamAdvancedTransfer,type StreamOptions,type StreamSink,type StreamResult,type StreamProgress} from './advanced-stream';
import {compileRowValidation} from './advanced-validation';
import type {TransferValue} from './advanced-transformation';
export interface QueueJob {id:string;plan:AdvancedTransferPlan}
export interface QueueAdapter {options:StreamOptions;source:AsyncIterable<readonly TransferValue[]>;sink:StreamSink;close():Promise<void>}
export interface QueueEntry {id:string;status:'pending'|'completed'|'failed'|'cancelled';result?:StreamResult;cleanupFailed?:boolean;adapterFailed?:boolean}
export interface QueueResult {status:'completed'|'failed'|'cancelled';entries:QueueEntry[]}
export interface QueueProgress {id:string;index:number;total:number;stream:Readonly<StreamProgress>}
export function createTransferQueue(jobs:readonly QueueJob[]):readonly QueueJob[]{
 if(!Array.isArray(jobs)||jobs.length<1||jobs.length>1000)throw Error('Invalid queue size.');
 const ids=new Set<string>(), endpoints=new Set<string>();
 return Object.freeze(Array.from(jobs,job=>{
  if(typeof job.id!=='string'||!job.id.trim()||job.id.length>128||ids.has(job.id))throw Error('Invalid or duplicate job ID.');
  const plan=createAdvancedTransferPlan(job.plan);const key=JSON.stringify([plan.direction,plan.connectionId,plan.database.toLowerCase(),plan.table.toLowerCase()]);
  if(endpoints.has(key))throw Error('Duplicate transfer endpoint.');ids.add(job.id);endpoints.add(key);
  return Object.freeze({id:job.id,plan});
 }));
}
/** Factory must verify endpoints, allocate distinct export destinations and clean up if opening fails. */
export async function runTransferQueue(jobs:readonly QueueJob[],open:(job:QueueJob)=>Promise<QueueAdapter>,signal?:AbortSignal,onProgress?:(p:QueueProgress)=>void):Promise<QueueResult>{
 const queue=createTransferQueue(jobs);const entries:QueueEntry[]=queue.map(j=>({id:j.id,status:'pending'}));
 for(let i=0;i<queue.length;i++){
  if(signal?.aborted)return {status:'cancelled',entries};
  const job=queue[i];const entry=entries[i];let adapter:QueueAdapter|undefined;
  try{
   adapter=await open(job);
   if(signal?.aborted){entry.status='cancelled';}else{
    const {sources,targets,mappings,rules}=adapter.options;
    const columns=compileRowValidation(sources,targets,mappings,rules).columns;
    if(columns.length!==job.plan.columns.length||columns.some((c,i)=>c!==job.plan.columns[i]))throw Error('Adapter columns differ from reviewed plan.');
    const result=await streamAdvancedTransfer({...adapter.options,batchSize:job.plan.batchSize,invalidPolicy:'stop',signal,onProgress:stream=>onProgress?.({id:job.id,index:i+1,total:queue.length,stream})},adapter.source,adapter.sink);
    entry.result=result;entry.status=result.status;
   }
  }catch{entry.status='failed';entry.adapterFailed=true;}
  finally{if(adapter)try{await adapter.close();}catch{entry.cleanupFailed=true;entry.status='failed';}}
  if(entry.status!=='completed')return {status:entry.status==='cancelled'?'cancelled':'failed',entries};
 }
 return {status:'completed',entries};
}
