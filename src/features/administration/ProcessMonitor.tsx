import { useEffect, useState, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw, Square, Unplug } from 'lucide-react';
import { Button, Input, IconButton, Dialog } from '../../components/ui';
import { EmptyState } from '../../components/ui/Feedback';
import './process-monitor.css';

type ProcessRow = { id:string; user:string; host:string; database:string|null; command:string; seconds:string; state:string|null; info:string|null };
type Snapshot = { rows:ProcessRow[]; truncated:boolean; observerId:string };
export default function ProcessMonitor({connectionId}:{connectionId:string}) {
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState(false);
 const [search,setSearch]=useState('');
 const [revision,setRevision]=useState(0);
 const [selected,setSelected]=useState<string|null>(null);
 const [action,setAction]=useState<{row:ProcessRow;mode:'query'|'connection';observerId:string}|null>(null);
 const [confirmation,setConfirmation]=useState('');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const running=useRef(false);
 const protectedRow=(row:ProcessRow)=>row.id===snapshot?.observerId||['system user','event_scheduler'].includes(row.user.toLowerCase())||row.command.toLowerCase().includes('daemon');
 function choose(row:ProcessRow,mode:'query'|'connection') {if(!snapshot||loading||error||protectedRow(row))return;setConfirmation('');setNotice('');setAction({row,mode,observerId:snapshot.observerId});}
 async function apply(){if(!action||confirmation!==action.row.id||running.current)return;running.current=true;setBusy(true);setNotice('');try{await invoke('database_process_kill',{connectionId,id:action.row.id,mode:action.mode,expectedUser:action.row.user,expectedHost:action.row.host,expectedCommand:action.row.command,expectedInfo:action.row.info,observerId:action.observerId,confirmed:true});setNotice('Server accepted the process action.');}catch(e){setNotice(typeof e==='string'?e:'Outcome unknown. Refresh before retrying.');}finally{running.current=false;setBusy(false);setAction(null);refresh();}}
 const refresh=()=>setRevision(v=>v+1);
 useEffect(()=>{
  let active=true;
  setLoading(true);setError(false);setSelected(null);setSnapshot(null);
  void invoke<Snapshot>('database_process_snapshot',{connectionId}).then(result=>{if(active)setSnapshot(result);}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[connectionId,revision]);
 const rows=snapshot?.rows??[];
 const needle=search.trim().toLowerCase();
 const visible=rows.filter(row=>[row.id,row.user,row.host,row.database,row.command,row.state].some(value=>value?.toLowerCase().includes(needle)));
 const detail=visible.find(row=>row.id===selected);
 return <section className="hex-admin-users hex-process-monitor" aria-busy={loading}>
  <div className="hex-admin-heading"><h2>Server processes</h2></div>
  <div className="hex-admin-user-toolbar"><Button size="compact" disabled={loading||busy} onClick={refresh}><RefreshCw size={14}/>Refresh</Button><Input aria-label="Search processes" placeholder="Search sessions" value={search} onChange={e=>setSearch(e.target.value)}/></div>
  <div className="hex-process-note">Visible sessions depend on server permissions. Query previews may contain sensitive data.</div>
  {error||!visible.length?<div className="hex-process-empty">{loading?<EmptyState loading title="Loading processes…"/>:error?<EmptyState tone="error" title="Unable to load processes" description="Check the connection and server permissions." onRetry={refresh}/>:rows.length?<EmptyState title="No matching processes" action={<Button size="compact" onClick={()=>setSearch('')}>Clear search</Button>}/>:<EmptyState title="No visible processes" onRetry={refresh}/>}</div>:<div className="hex-process-table"><table><thead><tr>{['ID','User','Host','Database','Command','Time (s)','State','Query','Actions'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(row=><tr key={row.id}><td>{row.id}</td><td>{row.user||'(anonymous)'}</td><td>{row.host}</td><td>{row.database??'—'}</td><td>{row.command}</td><td>{row.seconds}</td><td>{row.state??'—'}</td><td>{row.info?<Button size="compact" variant="ghost" onClick={()=>setSelected(row.id)}>View query</Button>:'—'}</td><td><div className="hex-process-actions"><IconButton label="Kill query" disabled={loading||busy||protectedRow(row)||row.command.toLowerCase()==='sleep'||!row.info} onClick={()=>choose(row,'query')}><Square size={14}/></IconButton><IconButton label="Terminate connection" disabled={loading||busy||protectedRow(row)} onClick={()=>choose(row,'connection')}><Unplug size={14}/></IconButton></div></td></tr>)}</tbody></table></div>}
  {detail&&<div className="hex-process-detail"><div className="hex-admin-heading"><h2>Query preview · Session {detail.id}</h2><Button size="compact" onClick={()=>setSelected(null)}>Close</Button></div><pre>{detail.info}</pre></div>}
  {notice&&<div className="hex-process-note" role="status">{notice}</div>}
  {action&&<Dialog open size="compact" title={action.mode==='query'?'Kill query':'Terminate connection'} icon={action.mode==='query'?<Square/>:<Unplug/>} onClose={()=>{if(!running.current)setAction(null);}} footer={<><Button disabled={busy} onClick={()=>setAction(null)}>Cancel</Button><Button variant="danger" loading={busy} disabled={confirmation!==action.row.id} onClick={()=>void apply()}>{action.mode==='query'?'Kill query':'Terminate connection'}</Button></>}><div className="hex-process-confirm"><p>Session {action.row.id} · {action.row.user}@{action.row.host}</p><p>{action.mode==='query'?'Stop the running statement. The connection and transaction may remain active.':'Disconnect the session. Uncommitted transactional changes may roll back. Other Hexora workspaces may be affected.'}</p><label>Type session ID to confirm<Input value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label></div></Dialog>}
  <footer className="hex-admin-footer" role="status">{loading?'Refreshing…':error?'Process snapshot unavailable':`${visible.length} of ${rows.length} visible sessions${snapshot?.truncated?' · Limited to 1,000':''}`}</footer>
 </section>;
}
