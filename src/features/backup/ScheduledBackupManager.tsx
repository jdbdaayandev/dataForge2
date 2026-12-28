import {needsBackupReview} from './backup-recovery';
import {localBackupHistory,type BackupHistoryEntry} from './backup-history';
import {useEffect,useRef,useState} from 'react';
import {Button,Dialog,Input} from '../../components/ui';
import {localBackupTaskStore,type StoredBackupTask} from './backup-task-store';
import type {BackupSchedule} from './backup-schedule';
import './scheduled-backup.css';
import {scheduledBackupExecutor} from './backup-execution.service';
import ScheduledBackupEditor,{type BackupDraft} from './ScheduledBackupEditor';

function scheduleLabel(s:BackupSchedule):string {
 if(s.kind==='interval')return `Every ${s.minutes} minutes`;
 const time=`${String(s.hour).padStart(2,'0')}:${String(s.minute).padStart(2,'0')} UTC`;
 return s.kind==='daily'?`Daily · ${time}`:`${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][s.weekday]} · ${time}`;
}
export default function ScheduledBackupManager({onClose,draft}:{onClose:()=>void;draft:BackupDraft}){
 const [history,setHistory]=useState<BackupHistoryEntry[]>([]),[historyError,setHistoryError]=useState('');
 useEffect(()=>{const load=()=>{try{setHistory(localBackupHistory().list());setHistoryError('');}catch{setHistoryError('Unable to read backup history.');}};load();window.addEventListener('hexora:backup-history',load);return ()=>window.removeEventListener('hexora:backup-history',load);},[]);
 const [editing,setEditing]=useState<string|null>(null);
 const [rows,setRows]=useState<StoredBackupTask[]>([]);
 const [error,setError]=useState(''),[query,setQuery]=useState(''),[pending,setPending]=useState<string|null>(null);
 function refresh(){try{setRows(localBackupTaskStore().list());setError('');}catch(e){setRows([]);setError(String(e));}setPending(null);}
 useEffect(()=>{refresh();const sync=()=>{try{setRows(localBackupTaskStore().list());}catch(e){setError(String(e));}};window.addEventListener('hexora:backup-finished',sync);return ()=>window.removeEventListener('hexora:backup-finished',sync);},[]);
 function mutate(id:string,remove:boolean){try{const store=localBackupTaskStore();const current=store.list().find(r=>r.task.id===id);if(!current)throw Error('Task no longer exists.');if(remove)store.remove(id);else store.upsert({...current.task,enabled:!current.task.enabled});refresh();}catch(e){setError(String(e));setPending(null);}}
 const lock=useRef(false);
 const [running,setRunning]=useState(false),[notice,setNotice]=useState('');
 async function runNow(id:string){if(lock.current)return;try{if(needsBackupReview(localBackupHistory().list(),id)&&!window.confirm('An earlier backup has an unconfirmed outcome. Inspect its output before retrying. Start a new backup with a unique filename?'))return;}catch{setNotice('Unable to verify backup history. Resolve the storage error before retrying.');return;}lock.current=true;setRunning(true);setNotice('');try{const row=localBackupTaskStore().list().find(r=>r.task.id===id);if(!row)throw Error('Task no longer exists');const result=await scheduledBackupExecutor.run(row.task);setNotice(`Backup completed: ${result.destination} · ${result.rows} records`);}catch(e){setNotice(`Backup not confirmed: ${String(e)}. Check the destination before retrying.`);}finally{lock.current=false;setRunning(false);}}
 const visible=rows.filter(({task})=>`${task.name} ${task.database} ${task.connectionId}`.toLowerCase().includes(query.trim().toLowerCase()));
 return <Dialog open size="wide" title="Scheduled Backup Manager" onClose={()=>{if(!lock.current)onClose();}} footer={<Button disabled={running} onClick={onClose}>Back to backup</Button>}>
 <section className="hex-schedule-manager">
 {editing!==null?<ScheduledBackupEditor key={editing} draft={draft} existing={rows.find(r=>r.task.id===editing)?.task} onCancel={()=>setEditing(null)} onDone={()=>{setEditing(null);refresh();}}/>:<>
 <p>Manage saved backup configurations. Enabled tasks run automatically while Hexora is open. Missed runs are coalesced; failed occurrences are not automatically retried.</p>
 <div className="hex-schedule-toolbar"><Input aria-label="Search tasks" placeholder="Search tasks or databases" value={query} onChange={e=>setQuery(e.target.value)}/><Button disabled={running} onClick={refresh}>Refresh</Button><Button variant="primary" disabled={running||!!error||!draft.tables.length||pending!==null} onClick={()=>setEditing('')}>New schedule</Button></div>
 {(running||notice)&&<p role="status">{running?"Writing backup…":notice}</p>}
 <p>{rows.length} tasks · {rows.filter(r=>r.task.enabled).length} enabled</p>
 {error&&<p role="alert">Unable to manage tasks: {error}. Refresh before making changes.</p>}
 <div className="hex-schedule-table"><table><thead><tr><th>Task / database</th><th>Schedule</th><th>Next run (UTC)</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visible.map(({task,nextRun})=><tr key={task.id}><td><strong>{task.name}</strong><small>{task.database} · {task.tables.length} tables</small></td><td>{scheduleLabel(task.schedule)}</td><td>{task.enabled?new Date(nextRun).toISOString().replace('T',' ').slice(0,16):'—'}</td><td>{task.enabled?'Enabled':'Disabled'}{needsBackupReview(history,task.id)&&<small>Review unconfirmed runs</small>}</td><td><div className="hex-schedule-toolbar"><Button size="compact" disabled={running||!!error||pending!==null} onClick={()=>void runNow(task.id)}>Run now</Button><Button size="compact" disabled={running||!!error||pending!==null} onClick={()=>setEditing(task.id)}>Edit</Button><Button size="compact" disabled={running||!!error||pending!==null} onClick={()=>mutate(task.id,false)}>{task.enabled?'Disable':'Enable'}</Button><Button size="compact" variant="danger" disabled={running||!!error||pending!==null} onClick={()=>setPending(task.id)}>Delete</Button></div></td></tr>)}</tbody></table>{!visible.length&&<p>{rows.length?'No matching tasks.':'No saved backup tasks.'}</p>}</div>
 <details><summary>Execution history ({history.length})</summary>{historyError&&<p role="alert">{historyError}</p>}<div className="hex-schedule-table"><table><thead><tr><th>Task</th><th>Finished (UTC)</th><th>Duration</th><th>Status</th><th>Output</th></tr></thead><tbody>{history.slice(0,100).map(r=><tr key={r.jobId}><td>{rows.find(x=>x.task.id===r.taskId)?.task.name??r.taskId}</td><td>{new Date(r.finishedAt).toISOString()}</td><td>{((r.finishedAt-r.startedAt)/1000).toFixed(1)} s</td><td>{r.status}</td><td>{r.destination}<small>{r.rows??'—'} rows · {r.bytes??'—'} bytes</small></td></tr>)}</tbody></table></div><p>Showing latest 100 of up to 1,000 saved runs. Unconfirmed output is not proof of a valid backup.</p></details>
 {pending&&<div role="alert" className="hex-schedule-confirm"><p>Delete schedule <strong>{rows.find(r=>r.task.id===pending)?.task.name}</strong>? Existing backup files will not be deleted.</p><Button onClick={()=>setPending(null)}>Cancel</Button> <Button variant="danger" onClick={()=>mutate(pending,true)}>Delete schedule</Button></div>}
 </>}
 </section></Dialog>;
}
