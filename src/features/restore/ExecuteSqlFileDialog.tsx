import {useRef,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {Button,Checkbox,Dialog,Input} from '../../components/ui';
import {pickRestoreSource,inspectRestoreSource,type RestoreProgress} from './restore.service';
import {readEnvironment} from '../guardian/environment';
export default function ExecuteSqlFileDialog({connectionId,schema,onClose,onChanged}:{connectionId:string;schema:string;onClose:()=>void;onChanged:()=>void}){
 const [path,setPath]=useState(''),[ack,setAck]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[count,setCount]=useState(0),[attempted,setAttempted]=useState(false);
 const lock=useRef(false),job=useRef<string|null>(null);
 let permitted=false;try{permitted=['development','testing'].includes(readEnvironment(connectionId));}catch{/* fail closed */}
 async function browse(){try{const p=await pickRestoreSource();if(p){setPath(p);setAck(false);}}catch(e){setStatus(String(e));}}
 async function start(){if(lock.current||attempted||!ack||!path)return;lock.current=true;setBusy(true);setStatus('Validating SQL file…');let stop:(()=>void)|undefined;try{
 if(!['development','testing'].includes(readEnvironment(connectionId)))throw new Error('SQL file execution requires a development or testing connection.');
 const source=await inspectRestoreSource(path);if(source.compressed)throw new Error('Select a plain SQL file.');
 const id=crypto.randomUUID();job.current=id;stop=await listen<RestoreProgress>('hexora-sql-file-progress',e=>{if(e.payload.jobId===id){setCount(e.payload.statements);setStatus('Executing SQL statements…');}});
 setAttempted(true);const n=await invoke<number>('sql_file_execute',{input:{connectionId,database:schema,path:source.path,jobId:id}});setCount(n);setStatus(`Completed: ${n} statements.`);
 }catch(e){setStatus(String(e));}finally{stop?.();job.current=null;lock.current=false;setBusy(false);onChanged();}}
 async function cancel(){if(!job.current)return;try{const ok=await invoke<boolean>('backup_job_cancel',{jobId:job.current});setStatus(ok?'Cancellation requested; waiting for current statement.':'Job not available yet.');}catch(e){setStatus(String(e));}}
 return <Dialog open title="Execute SQL File" size="wide" onClose={()=>{if(!lock.current)onClose();}} footer={<>{busy&&<Button onClick={()=>void cancel()}>Stop</Button>}<Button disabled={busy} onClick={onClose}>Close</Button><Button variant="primary" disabled={!permitted||busy||attempted||!ack||!path.trim()} onClick={()=>void start()}>Start</Button></>}>
 <div className="df-export-body"><p>Target database: <strong>{schema}</strong></p><p>Only trusted UTF-8 scripts with supported table DDL and DML. SQL may reference other databases. Changes can be permanent and partial.</p><label>SQL file</label><div className="hex-backup-actions"><Input aria-label="SQL file" value={path} readOnly/><Button disabled={busy||attempted} onClick={()=>void browse()}>Browse…</Button></div><Checkbox disabled={busy||attempted} checked={ack} onChange={e=>setAck(e.target.checked)} label="I reviewed the script and destination and accept the risk of partial changes."/>{!permitted&&<p role="alert">Only development and testing connections are allowed. Set the connection environment in the query workspace.</p>}<p>Statements completed: {count}</p><p role="status" style={{overflowWrap:'anywhere'}}>{status||'Ready'}</p></div></Dialog>;
}
