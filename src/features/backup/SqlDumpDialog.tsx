import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { Button, Dialog } from '../../components/ui';
import { backupStructure, loadBackupInventory, pickBackupDestination, type StructureProgress, type StructureResult } from './backup.service';
export type DumpMode = 'structure' | 'both' | 'data';
export const dumpModes: {mode:DumpMode;label:string}[] = [{mode:'structure',label:'Structure Only'},{mode:'both',label:'Structure and Data'},{mode:'data',label:'Data Only'}];
export default function SqlDumpDialog({connectionId,schema,table,mode,onClose}:{connectionId:string;schema:string;table?:string;mode:DumpMode;onClose:()=>void}) {
 const started=useRef(false), active=useRef(true), close=useRef(onClose), job=useRef<string|null>(null), locked=useRef(true);
 close.current=onClose;
 const [running,setRunning]=useState(true),[stopping,setStopping]=useState(false),[status,setStatus]=useState('Choose destination…'),[error,setError]=useState(''),[progress,setProgress]=useState<StructureProgress|null>(null),[result,setResult]=useState<StructureResult|null>(null);
 useEffect(()=>{active.current=true;if(!started.current){started.current=true;void (async()=>{let unlisten:(()=>void)|undefined;try{
 const destination=await pickBackupDestination(false);if(!active.current)return;if(!destination){close.current();return;}
 setStatus('Loading table inventory…');const inventory=await loadBackupInventory(connectionId,schema);if(!active.current)return;
 const tables=inventory.objects.filter(o=>o.kind==='BASE TABLE'&&(!table||o.name===table)).map(o=>o.name);if(!tables.length)throw new Error('No matching visible base tables.');
 const jobId=crypto.randomUUID();unlisten=await listen<StructureProgress>('hexora-structure-progress',e=>{if(active.current&&e.payload.jobId===jobId)setProgress(e.payload);});if(!active.current)return;
 job.current=jobId;setStatus('Writing SQL file…');const output=await backupStructure({connectionId,database:schema,tables,destination,jobId,includeStructure:mode!=='data',includeData:mode!=='structure',includeObjects:!table&&mode!=='data',compressed:false});if(active.current)setResult(output);
 }catch(e){if(active.current)setError(String(e));}finally{unlisten?.();job.current=null;locked.current=false;if(active.current)setRunning(false);}})();}return()=>{active.current=false;};},[connectionId,schema,table,mode]);
 async function cancel(){if(!job.current||stopping)return;setStopping(true);try{const accepted=await invoke<boolean>('backup_job_cancel',{jobId:job.current});if(accepted)setStatus('Cancellation requested…');else{setStatus('Cancellation not yet available. Try again.');setStopping(false);}}catch(e){setStatus(String(e));setStopping(false);}}
 return <Dialog open title="Dump SQL File" onClose={()=>{if(!locked.current)onClose();}} footer={<>{running&&job.current&&<Button disabled={stopping} onClick={()=>void cancel()}>{stopping?'Stopping…':'Cancel dump'}</Button>}<Button disabled={running} onClick={onClose}>{result?'Finish':'Close'}</Button></>}><p>{schema}{table?`.${table}`:''} · {dumpModes.find(m=>m.mode===mode)?.label}</p><p role="status">{result?'Dump completed':error?'Dump failed':status}</p>{progress&&<><progress max={progress.total||1} value={progress.completed}/><p>{progress.completed} / {progress.total} tables · {progress.rows} records · {progress.current}</p></>}{error&&<p role="alert">{error}</p>}{result&&<p>{result.tables} tables · {result.rows} records<br/>{result.destination}</p>}</Dialog>;
}
