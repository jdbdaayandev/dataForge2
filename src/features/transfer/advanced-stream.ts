import {compileRowValidation,type ValidationColumn,type PreviewIssue} from './advanced-validation';
import type {TransferColumnMapping} from './advanced-column-mapping';
import type {ColumnTransformation,TransferValue} from './advanced-transformation';
export interface StreamOptions {sources:readonly string[];targets:readonly ValidationColumn[];mappings:readonly TransferColumnMapping[];rules:readonly ColumnTransformation[];batchSize:number;invalidPolicy:'stop'|'skip';signal?:AbortSignal;onProgress?:(p:Readonly<StreamProgress>)=>void}
export interface StreamProgress {read:number;confirmed:number;invalid:number;batches:number;uncertain:boolean}
export interface StreamResult extends StreamProgress {status:'completed'|'failed'|'cancelled';issues:PreviewIssue[];reason?:'validation'|'io'|'oversized'|'receipt'}
/** Adapter must write atomically and return only after durable commit. No automatic retries. */
export interface StreamSink {write(columns:readonly string[],rows:readonly (readonly TransferValue[])[]):Promise<number>}
const MAX_BYTES=4*1024*1024;
export async function streamAdvancedTransfer(options:StreamOptions,source:AsyncIterable<readonly TransferValue[]>,sink:StreamSink):Promise<StreamResult>{
 const {batchSize,invalidPolicy,signal,onProgress}=options;
 if(!Number.isInteger(batchSize)||batchSize<1||batchSize>1000||!['stop','skip'].includes(invalidPolicy))throw Error('Invalid streaming options.');
 const validator=compileRowValidation(options.sources,options.targets,options.mappings,options.rules);
 const p:StreamProgress={read:0,confirmed:0,invalid:0,batches:0,uncertain:false};const issues:PreviewIssue[]=[];let batch:TransferValue[][]=[],bytes=0;let reason:StreamResult['reason'];
 const emit=()=>{try{onProgress?.(Object.freeze({...p}));}catch{/* observer cannot interrupt transfer */}};
 const flush=async()=>{if(!batch.length||signal?.aborted)return;p.uncertain=true;const count=await sink.write(validator.columns,batch);if(count!==batch.length){reason='receipt';throw Error('Unexpected receipt');}p.confirmed+=count;p.batches++;p.uncertain=false;batch=[];bytes=0;emit();};
 try{if(!signal?.aborted)for await(const row of source){if(signal?.aborted)break;p.read++;
 const rawSize=row.reduce((n,v)=>n+(v===null?1:typeof v==='string'?v.length*4+8:MAX_BYTES+1),0);if(rawSize>MAX_BYTES){reason='oversized';throw Error('Oversized row');}
 const checked=validator.check(row,p.read);if(checked.issues.length||!checked.values){p.invalid++;issues.push(...checked.issues.slice(0,1000-issues.length));if(invalidPolicy==='stop'){reason='validation';throw Error('Invalid row');}emit();continue;}
 const size=checked.values.reduce((n,v)=>n+(v===null?8:v.length*4+8),0);if(size>MAX_BYTES){reason='oversized';throw Error('Oversized row');}if(bytes+size>MAX_BYTES)await flush();if(signal?.aborted)break;batch.push(checked.values);bytes+=size;if(batch.length>=batchSize)await flush();}
 await flush();emit();return {...p,status:signal?.aborted?'cancelled':'completed',issues};
 }catch{emit();return {...p,status:'failed',issues,reason:reason??'io'};}
}
