import {streamMigration,validateStreamRequest,type StreamAdapter,type StreamRequest,type StreamResult,type StreamProgress} from './migration-stream';
import {verifyMigration,type VerificationEvidence,type VerificationReport} from './migration-verification';
import {endpointKey} from './migration-plan';
export interface MigrationRunAdapter extends StreamAdapter { evidence(result:StreamResult):Promise<VerificationEvidence> }
export interface TableRun {table:string;result:StreamResult;verification?:VerificationReport;verificationError?:string}
/** Adapter factory must provide fresh, independently verified sessions for each table.
 * Evidence must be captured before close; the adapter retains it for evidence(). */
export async function runMigration(requests:readonly StreamRequest[],factory:(request:StreamRequest)=>Promise<MigrationRunAdapter>,signal?:AbortSignal,progress?:(table:string,p:StreamProgress)=>void):Promise<{status:'completed'|'failed'|'cancelled';tables:TableRun[];error?:string}>{
 if(!requests.length)throw Error('Select at least one table.');
 const snapshot=requests.map(r=>({...r,source:{...r.source},target:{...r.target},sourceColumns:[...r.sourceColumns],targetColumns:[...r.targetColumns]}));
 const first=snapshot[0];const sources=new Set<string>(),targets=new Set<string>();
 for(const r of snapshot){validateStreamRequest(r);if(endpointKey(r.source)!==endpointKey(first.source)||endpointKey(r.target)!==endpointKey(first.target))throw Error('All tables must use the same endpoints.');const s=r.sourceTable.toLowerCase(),t=r.targetTable.toLowerCase();if(sources.has(s)||targets.has(t))throw Error('Duplicate table mapping.');sources.add(s);targets.add(t);}
 const tables:TableRun[]=[];
 for(const r of snapshot){if(signal?.aborted)return {status:'cancelled',tables};try{const adapter=await factory(r);const result=await streamMigration(r,adapter,signal,p=>progress?.(r.sourceTable,p));const entry:TableRun={table:r.sourceTable,result};tables.push(entry);if(result.status!=='completed')return {status:result.status,tables};try{entry.verification=verifyMigration(result,await adapter.evidence(result));}catch(e){entry.verificationError=String(e);return {status:'failed',tables,error:'Verification unavailable.'};}if(entry.verification.status!=='counts-match')return {status:'failed',tables,error:'Verification requires review.'};}catch(e){return {status:'failed',tables,error:String(e)};}}
 return {status:'completed',tables};
}
