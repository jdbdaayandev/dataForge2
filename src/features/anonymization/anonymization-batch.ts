import {compileAnonymization} from './anonymization-compiler';
import type {MaskValue} from './masking-engine';
import type {RelationshipTable} from './relationship-engine';
export interface AnonymizationAdapter {
 /** Adapter must verify physical destination identity and isolation, not merely aliases. */
 verifySeparateEmptyDestination():Promise<boolean>;
 read(table:string):AsyncIterable<readonly MaskValue[]>;
 /** Atomic insert-only batch. Resolve only after confirmed commit. */
 insert(table:string,rows:readonly (readonly MaskValue[])[]):Promise<void>;
}
export interface BatchReport {status:'completed'|'cancelled'|'failed'|'uncertain';confirmed:number;uncertain:number;table:string|null;code?:'read-or-transform'|'write-unconfirmed'}
export async function executeAnonymization(profile:unknown,tables:readonly RelationshipTable[],secret:Uint8Array,adapter:AnonymizationAdapter,options:{batchSize?:number;signal?:AbortSignal;onProgress?:(report:Readonly<BatchReport>)=>void}={}):Promise<BatchReport>{
 const signal=options.signal,onProgress=options.onProgress;
 const limit=options.batchSize??500;if(!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Invalid batch size.');
 const compiled=await compileAnonymization(profile,tables,secret);
 const report:BatchReport={status:'completed',confirmed:0,uncertain:0,table:null};
 const notify=()=>{try{onProgress?.(Object.freeze({...report}));}catch{/* Observer cannot change write outcome. */}};
 if(signal?.aborted)return {...report,status:'cancelled'};
 if(await adapter.verifySeparateEmptyDestination()!==true)throw Error('Destination isolation not verified.');
 for(const table of compiled.affectedTables){if(signal?.aborted){report.status='cancelled';break;}report.table=table;let batch:MaskValue[][]=[],bytes=0;
 const flush=async()=>{if(signal?.aborted){report.status='cancelled';return false;}if(!batch.length)return true;const count=batch.length;try{await adapter.insert(table,batch);}catch{report.status='uncertain';report.code='write-unconfirmed';report.uncertain=count;return false;}report.confirmed+=count;batch=[];bytes=0;notify();return true;};
 try{for await(const row of adapter.read(table)){if(signal?.aborted){report.status='cancelled';break;}const output=await compiled.transform(table,row);const size=output.reduce((n,v)=>n+8+(v===null?0:v.length*2),0);if(size>4194304)throw Error('Oversized output row.');if(bytes+size>4194304&&!await flush())break;batch.push(output);bytes+=size;if(batch.length>=limit&&!await flush())break;}if(report.status==='completed')await flush();}catch{if(report.status==='completed'){report.status='failed';report.code='read-or-transform';}}
 if(report.status!=='completed')break;
 }
 notify();return {...report};
}
