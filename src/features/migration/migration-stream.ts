import {validateEndpoints,type MigrationEndpoint} from './migration-plan';
export type MigrationValue = string | null | Uint8Array;
export type MigrationRow = readonly MigrationValue[];
export interface StreamRequest {source:MigrationEndpoint;target:MigrationEndpoint;sourceTable:string;targetTable:string;sourceColumns:readonly string[];targetColumns:readonly string[];batchSize:number;conflictPolicy?:ConflictPolicy}
/** Adapter must pin a consistent source snapshot, verify physical identity and schema,
 * and use parameterized, atomic INSERT-only batches. No retry on uncertain commit. */
export type ConflictPolicy = 'stop' | 'skip-duplicate';
export interface ConflictBatchResult {inserted:number;skippedDuplicates:number}
export interface StreamAdapter {
 verify(request:StreamRequest):Promise<void>;
 read(request:StreamRequest):AsyncIterable<MigrationRow>;
 insert(request:StreamRequest,rows:readonly MigrationRow[]):Promise<number>;
 /** Optional capability: atomic insert-only batch, skipping only verified duplicate-key errors. Never INSERT IGNORE or REPLACE. */
 insertSkippingDuplicates?(request:StreamRequest,rows:readonly MigrationRow[]):Promise<ConflictBatchResult>;
 close():Promise<void>;
}
export interface StreamResult {status:'completed'|'failed'|'cancelled';confirmedRows:number;skippedDuplicates:number;uncertainBatch:boolean;error?:string}
function identifier(s:string){return typeof s==='string'&&s.trim().length>0&&[...s].length<=64&&!/[\x00-\x1f\x7f]/.test(s);}
export function validateStreamRequest(r:StreamRequest){validateEndpoints(r.source,r.target);if(r.conflictPolicy!==undefined&&r.conflictPolicy!=='stop'&&r.conflictPolicy!=='skip-duplicate')throw Error('Unsupported conflict policy.');if(!identifier(r.sourceTable)||!identifier(r.targetTable)||!Number.isInteger(r.batchSize)||r.batchSize<1||r.batchSize>1000)throw Error('Invalid table or batch size.');for(const cols of [r.sourceColumns,r.targetColumns])if(!cols.length||cols.some(c=>!identifier(c))||new Set(cols.map(c=>c.toLowerCase())).size!==cols.length)throw Error('Invalid or duplicate columns.');if(r.sourceColumns.length!==r.targetColumns.length)throw Error('Column counts differ.');}
export interface StreamProgress {phase:'verifying'|'reading'|'writing'|'closing'|'completed'|'failed'|'cancelled';confirmedRows:number;skippedDuplicates:number;confirmedBatches:number;elapsedMs:number;rowsPerSecond:number;uncertainBatch:boolean}
export async function streamMigration(request:StreamRequest,adapter:StreamAdapter,signal?:AbortSignal,onProgress?:(progress:StreamProgress)=>void):Promise<StreamResult>{
 validateStreamRequest(request);
 const r:StreamRequest=Object.freeze({...request,source:Object.freeze({...request.source}),target:Object.freeze({...request.target}),sourceColumns:Object.freeze([...request.sourceColumns]),targetColumns:Object.freeze([...request.targetColumns])});
 let confirmedRows=0,skippedDuplicates=0,uncertainBatch=false,batch:MigrationRow[]=[],bytes=0;
 let result:StreamResult;
 const started=performance.now();let confirmedBatches=0;
 const publish=(phase:StreamProgress['phase'])=>{const elapsedMs=Math.max(0,performance.now()-started);try{onProgress?.({phase,confirmedRows,skippedDuplicates,confirmedBatches,elapsedMs,rowsPerSecond:elapsedMs>0?(confirmedRows+skippedDuplicates)*1000/elapsedMs:0,uncertainBatch});}catch{/* Observers must not affect database outcomes. */}};
 publish('verifying');
 const flush=async()=>{if(!batch.length)return;if(signal?.aborted)throw Error('Cancelled');publish('writing');if(signal?.aborted)throw Error('Cancelled');uncertainBatch=true;const outcome=r.conflictPolicy==='skip-duplicate'?await adapter.insertSkippingDuplicates!(r,batch):{inserted:await adapter.insert(r,batch),skippedDuplicates:0};if(!Number.isSafeInteger(outcome.inserted)||!Number.isSafeInteger(outcome.skippedDuplicates)||outcome.inserted<0||outcome.skippedDuplicates<0||outcome.inserted+outcome.skippedDuplicates!==batch.length)throw Error('Unexpected batch outcome.');confirmedRows+=outcome.inserted;skippedDuplicates+=outcome.skippedDuplicates;uncertainBatch=false;batch=[];bytes=0;confirmedBatches++;publish('reading');};
 try{if(signal?.aborted)throw Error('Cancelled');if(r.conflictPolicy==='skip-duplicate'&&!adapter.insertSkippingDuplicates)throw Error('Adapter does not support verified duplicate skipping.');await adapter.verify(r);if(signal?.aborted)throw Error('Cancelled');publish('reading');for await(const row of adapter.read(r)){if(signal?.aborted)throw Error('Cancelled');if(row.length!==r.sourceColumns.length)throw Error('Unexpected row width.');let size=0;for(const v of row){if(v!==null&&typeof v!=='string'&&!(v instanceof Uint8Array))throw Error('Unsupported value.');size+=typeof v==='string'?v.length*4:v?.byteLength??1;}if(size>4*1024*1024)throw Error('Row exceeds batch byte limit.');if(bytes+size>4*1024*1024)await flush();batch.push(row.map(v=>v instanceof Uint8Array?v.slice():v));bytes+=size;if(batch.length>=r.batchSize)await flush();}await flush();result={status:signal?.aborted?'cancelled':'completed',confirmedRows,skippedDuplicates,uncertainBatch};}catch(e){result={status:signal?.aborted&&!uncertainBatch?'cancelled':'failed',confirmedRows,skippedDuplicates,uncertainBatch,error:String(e)};}
 publish('closing');try{await adapter.close();}catch(e){result={...result,status:'failed',error:[result.error,String(e)].filter(Boolean).join('; ')};}publish(result.status);return result;
}
