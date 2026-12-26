import {useEffect,useRef,useState} from 'react';
import {FileCode,FolderOpen,Play,Square,X} from 'lucide-react';
import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {Button,Checkbox,Dialog,Input,Progress,Select} from '../../components/ui';
import {confirmAction} from '../../components/ui/action-dialog';
import {pickRestoreSource,inspectRestoreSource,type RestoreSource} from './restore.service';
import {readEnvironment} from '../guardian/environment';
import './execute-sql-file.css';
type Event = {jobId:string;statements:number;total:number;failed:number;message:string};
export default function ExecuteSqlFileDialog({connectionId,connectionName,schema,onClose,onChanged}:{connectionId:string;connectionName:string;schema:string;onClose:()=>void;onChanged:()=>void}){
 const [source,setSource]=useState<RestoreSource|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState('Ready'),[count,setCount]=useState(0),[total,setTotal]=useState(0),[failed,setFailed]=useState(0),[attempted,setAttempted]=useState(false),[continueOnError,setContinue]=useState(false),[refresh,setRefresh]=useState(true),[elapsed,setElapsed]=useState(0),[logs,setLogs]=useState<string[]>([]),[browsing,setBrowsing]=useState(false);
 const [encoding,setEncoding]=useState("auto");
 const lock=useRef(false),job=useRef<string|null>(null),started=useRef(0),failures=useRef(0);
 let permitted=false;try{permitted=['development','testing'].includes(readEnvironment(connectionId));}catch{/* fail closed */}
 useEffect(()=>{if(!busy)return;const timer=window.setInterval(()=>{if(started.current)setElapsed(Math.floor((Date.now()-started.current)/1000));},250);return()=>window.clearInterval(timer);},[busy]);
 async function browse(){if(browsing||lock.current)return;setBrowsing(true);try{const p=await pickRestoreSource();if(p){setSource(null);const file=await inspectRestoreSource(p);if(file.compressed)throw new Error('Select a plain SQL file.');setSource(file);setStatus('Ready');setAttempted(false);setLogs([]);setCount(0);setTotal(0);setFailed(0);setElapsed(0);}}catch(e){setStatus(String(e));}finally{setBrowsing(false);}}
 async function start(){if(lock.current||attempted||!source||!permitted)return;lock.current=true;let stop:(()=>void)|undefined;let executed=false;try{
 if(!await confirmAction(`Execute this SQL file on ${connectionName} / ${schema}? Changes may be permanent or partial, and scripts may reference other databases.`))return;
 if(!['development','testing'].includes(readEnvironment(connectionId)))throw new Error('SQL file execution requires a development or testing connection.');
 setBusy(true);setAttempted(true);started.current=Date.now();failures.current=0;setStatus('Validating SQL file…');setLogs(['Validating SQL file…']);
 const id=crypto.randomUUID();job.current=id;stop=await listen<Event>('hexora-sql-file-progress',e=>{const p=e.payload;if(p.jobId!==id)return;setCount(p.statements);setTotal(p.total);setFailed(p.failed);setStatus('Executing SQL statements…');if(p.failed>failures.current||p.statements===0)setLogs(old=>[...old,p.message].slice(-100));failures.current=p.failed;});
 executed=true;const n=await invoke<number>('sql_file_execute',{input:{connectionId,database:schema,path:source.path,jobId:id,continueOnError,encoding}});setStatus(`Finished: ${n} succeeded, ${failures.current} failed.`);setLogs(old=>[...old,`Finished: ${n} succeeded, ${failures.current} failed.`].slice(-100));
 }catch(e){setStatus(String(e));setLogs(old=>[...old,String(e)].slice(-100));}finally{stop?.();job.current=null;lock.current=false;setBusy(false);if(started.current)setElapsed(Math.floor((Date.now()-started.current)/1000));if(executed&&refresh)onChanged();}}
 async function cancel(){if(!job.current)return;try{const ok=await invoke<boolean>('backup_job_cancel',{jobId:job.current});setStatus(ok?'Cancellation requested; waiting for current statement.':'Job not available yet.');}catch(e){setStatus(String(e));}}
 return <Dialog open size="compact" icon={<FileCode/>} title="Execute SQL File" onClose={()=>{if(!lock.current&&!browsing)onClose();}} footer={<><span className="hex-sql-footer-status" role="status">{busy?'Running…':attempted?'Finished':'Ready'}</span>{busy&&<Button onClick={()=>void cancel()}><Square aria-hidden="true"/>Stop</Button>}<Button disabled={busy||browsing} onClick={onClose}><X aria-hidden="true"/>Close</Button><Button variant="primary" disabled={!permitted||busy||browsing||attempted||!source} onClick={()=>void start()}><Play aria-hidden="true"/>Start</Button></>}>
 <div className="hex-sql-file"><div className="hex-sql-target"><div><small>Connection</small><strong>{connectionName}</strong></div><div><small>Database</small><strong>{schema}</strong></div></div>
 <label htmlFor="hex-sql-path">SQL file</label><div className="hex-sql-path"><Input id="hex-sql-path" value={source?.path??''} placeholder="Select SQL file…" readOnly/><Button disabled={busy||browsing} onClick={()=>void browse()}><FolderOpen aria-hidden="true"/>Browse…</Button></div>{source&&<small>{(Number(source.bytes)/1024).toLocaleString(undefined,{maximumFractionDigits:1})} KiB</small>}
 <label>Encoding</label><div className="hex-sql-encoding"><Select size="compact" label="Encoding" value={encoding} options={[{label:"Auto Detect",value:"auto"},{label:"UTF-8 / BOM",value:"utf-8"},{label:"UTF-16 LE",value:"utf-16le"},{label:"UTF-16 BE",value:"utf-16be"},{label:"Windows-1252",value:"windows-1252"},{label:"GBK",value:"gbk"},{label:"Big5",value:"big5"},{label:"Shift-JIS",value:"shift_jis"},{label:"EUC-KR",value:"euc-kr"},{label:"Windows-874 / Thai",value:"windows-874"}]} onChange={setEncoding} disabled={busy}/></div>
 <Checkbox checked={continueOnError} disabled={busy} onChange={e=>setContinue(e.target.checked)} label="Continue on error"/><Checkbox checked={refresh} disabled={busy} onChange={e=>setRefresh(e.target.checked)} label="Refresh database after execution"/>
 {!permitted&&<p role="alert">Only development and testing connections are allowed.</p>}
 {(attempted||busy)&&<section className="hex-sql-progress"><Progress value={total?count/total*100:0} label="Statements processed"/><small>{count} / {total||'…'} statements · {failed} failed · {elapsed}s</small><div className="hex-sql-log" role="log">{logs.map((line,i)=><div key={i}>{line}</div>)}</div></section>}
 {status!=='Ready'&&<p role="status">{status}</p>}</div></Dialog>;
}
