import {generate,validate,type Cell,type Config} from './generator';
export const DIRECT_BATCH_SIZE=500;
export function validateDirect(config:Config){
 validate(config);
 if(!config.schema||['mysql','information_schema','performance_schema','sys'].includes(config.schema.toLowerCase()))throw Error('Select a non-system database.');
}
export async function insertGenerated(config:Config, send:(rows:(string|null)[][])=>Promise<number>, cancelled:()=>boolean, progress:(committed:number)=>void, rows:Iterable<Cell[]>=generate(config)){
 validateDirect(config);let committed=0;let batch:(string|null)[][]=[];
 const flush=async()=>{if(!batch.length||cancelled())return;const count=batch.length;try{const n=await send(batch);if(n!==count)throw Error('Unexpected committed row count.');}catch(e){throw Error(`${committed.toLocaleString()} rows confirmed committed before failed batch. Verify destination before retrying. ${String(e)}`);}committed+=count;batch=[];progress(committed);};
 for(const row of rows){if(cancelled())break;batch.push(row.map(v=>v===null?null:String(v)));if(batch.length===DIRECT_BATCH_SIZE){await flush();if(cancelled())break;await new Promise<void>(r=>setTimeout(r,0));}}
 if(!cancelled())await flush();return committed;
}
