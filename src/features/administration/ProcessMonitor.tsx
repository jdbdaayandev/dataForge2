import { useEffect, useState, useRef, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw, Square, Unplug } from 'lucide-react';
import { Button, Input, IconButton, Dialog, Select } from '../../components/ui';
import { EmptyState } from '../../components/ui/Feedback';
import './process-monitor.css';

type ProcessRow = { id:string; user:string; host:string; database:string|null; command:string; seconds:string; state:string|null; info:string|null };
type Snapshot = { rows:ProcessRow[]; truncated:boolean; observerId:string };
export default function ProcessMonitor({connectionId}:{connectionId:string}) {
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState(false);
 const [search,setSearch]=useState('');
 const [interval,setIntervalValue]=useState("0");
 const [updated,setUpdated]=useState<number|null>(null);
 const request=useRef(false);
 const generation=useRef(0);
 const [selected,setSelected]=useState<string|null>(null);
 const [action,setAction]=useState<{row:ProcessRow;mode:'query'|'connection';observerId:string}|null>(null);
 const [confirmation,setConfirmation]=useState('');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const running=useRef(false);
 const protectedRow=(row:ProcessRow)=>row.id===snapshot?.observerId||['system user','event_scheduler'].includes(row.user.toLowerCase())||row.command.toLowerCase().includes('daemon');
 function choose(row:ProcessRow,mode:'query'|'connection') {if(!snapshot||loading||error||protectedRow(row))return;setConfirmation('');setNotice('');setAction({row,mode,observerId:snapshot.observerId});}
 async function apply(){if(!action||confirmation!==action.row.id||running.current)return;running.current=true;setBusy(true);setNotice('');try{await invoke('database_process_kill',{connectionId,id:action.row.id,mode:action.mode,expectedUser:action.row.user,expectedHost:action.row.host,expectedCommand:action.row.command,expectedInfo:action.row.info,observerId:action.observerId,confirmed:true});setNotice('Server accepted the process action.');}catch(e){setNotice(typeof e==='string'?e:'Outcome unknown. Refresh before retrying.');}finally{running.current=false;setBusy(false);setAction(null);refresh();}}
 const refresh=useCallback(async()=>{
  if(request.current||running.current||document.hidden)return;
  const token=generation.current;
  request.current=true;setLoading(true);
  try{const result=await invoke<Snapshot>('database_process_snapshot',{connectionId});if(token===generation.current){setSnapshot(result);setError(false);setUpdated(Date.now());}}
  catch{if(token===generation.current)setError(true);}
  finally{if(token===generation.current){request.current=false;setLoading(false);}}
 },[connectionId]);
 useEffect(()=>{
  generation.current++;request.current=false;setSnapshot(null);setUpdated(null);setError(false);setSelected(null);setLoading(true);void refresh();
  return()=>{generation.current++;request.current=false;};
 },[refresh]);
 useEffect(()=>{
  if(interval==='0'||action||busy)return;
  const tick=()=>{if(!document.hidden)void refresh();};
  const timer=window.setInterval(tick,Number(interval)*1000);
  return()=>window.clearInterval(timer);
 },[interval,action,busy,refresh]);
 const rows=snapshot?.rows??[];
 const idle=rows.filter(row=>row.command.toLowerCase()==='sleep').length;
 const longRunning=(row:ProcessRow)=>row.command.toLowerCase()==='query'&&Number(row.seconds)>=30;
 const active=rows.filter(row=>row.command.toLowerCase()==='query').length;
 const longCount=rows.filter(longRunning).length;
 const needle=search.trim().toLowerCase();
 const visible=rows.filter(row=>[row.id,row.user,row.host,row.database,row.command,row.state].some(value=>value?.toLowerCase().includes(needle)));
 const detail=visible.find(row=>row.id===selected);
 return <section className="hex-admin-users hex-process-monitor" aria-busy={loading}>
  <div className="hex-admin-heading"><h2>Server processes</h2></div>
  <div className="hex-admin-user-toolbar"><Button size="compact" disabled={loading||busy} onClick={()=>void refresh()}><RefreshCw size={14}/>Refresh</Button><Select size="compact" label="Auto refresh" value={interval} options={[{value:"0",label:"Auto refresh: Off"},{value:"2",label:"Every 2 seconds"},{value:"5",label:"Every 5 seconds"},{value:"10",label:"Every 10 seconds"},{value:"30",label:"Every 30 seconds"}]} onChange={setIntervalValue}/><Input aria-label="Search processes" placeholder="Search sessions" value={search} onChange={e=>setSearch(e.target.value)}/></div>
  <div className="hex-process-note">Visible sessions depend on server permissions. Query previews may contain sensitive data.</div>
  <div className="hex-process-summary" aria-label="Visible session counters"><span>Sessions <strong>{rows.length}</strong></span><span>Queries <strong>{active}</strong></span><span>Idle <strong>{idle}</strong></span><span>Long queries (30s+) <strong>{longCount}</strong></span></div>
  {error&&snapshot&&<div className="hex-process-note" role="alert">Refresh failed. Showing last successful snapshot; actions disabled until refresh succeeds.</div>}
  {(!snapshot&&error)||!visible.length?<div className="hex-process-empty">{loading&&!snapshot?<EmptyState loading title="Loading processes…"/>:error&&!snapshot?<EmptyState tone="error" title="Unable to load processes" description="Check the connection and server permissions." onRetry={()=>void refresh()}/>:rows.length?<EmptyState title="No matching processes" action={<Button size="compact" onClick={()=>setSearch('')}>Clear search</Button>}/>:<EmptyState title="No visible processes" onRetry={()=>void refresh()}/>}</div>:<div className="hex-process-table"><table><thead><tr>{['ID','User','Host','Database','Command','Time (s)','State','Query','Actions'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(row=><tr key={row.id}><td>{row.id}</td><td>{row.user||'(anonymous)'}</td><td>{row.host}</td><td>{row.database??'—'}</td><td>{row.command}</td><td className={longRunning(row)?"hex-process-long":undefined}>{row.seconds}{longRunning(row)?" · Long query":""}</td><td>{row.state??'—'}</td><td>{row.info?<Button size="compact" variant="ghost" onClick={()=>setSelected(row.id)}>View query</Button>:'—'}</td><td><div className="hex-process-actions"><IconButton label="Kill query" disabled={loading||busy||error||protectedRow(row)||row.command.toLowerCase()==='sleep'||!row.info} onClick={()=>choose(row,'query')}><Square size={14}/></IconButton><IconButton label="Terminate connection" disabled={loading||busy||error||protectedRow(row)} onClick={()=>choose(row,'connection')}><Unplug size={14}/></IconButton></div></td></tr>)}</tbody></table></div>}
  {detail&&<div className="hex-process-detail"><div className="hex-admin-heading"><h2>Query preview · Session {detail.id}</h2><Button size="compact" onClick={()=>setSelected(null)}>Close</Button></div><pre>{detail.info}</pre></div>}
  {notice&&<div className="hex-process-note" role="status">{notice}</div>}
  {action&&<Dialog open size="compact" title={action.mode==='query'?'Kill query':'Terminate connection'} icon={action.mode==='query'?<Square/>:<Unplug/>} onClose={()=>{if(!running.current)setAction(null);}} footer={<><Button disabled={busy} onClick={()=>setAction(null)}>Cancel</Button><Button variant="danger" loading={busy} disabled={confirmation!==action.row.id} onClick={()=>void apply()}>{action.mode==='query'?'Kill query':'Terminate connection'}</Button></>}><div className="hex-process-confirm"><p>Session {action.row.id} · {action.row.user}@{action.row.host}</p><p>{action.mode==='query'?'Stop the running statement. The connection and transaction may remain active.':'Disconnect the session. Uncommitted transactional changes may roll back. Other Hexora workspaces may be affected.'}</p><label>Type session ID to confirm<Input value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label></div></Dialog>}
  <footer className="hex-admin-footer" role="status">{loading?'Refreshing…':error?'Refresh failed · Last snapshot may be stale':`${visible.length} of ${rows.length} visible sessions${snapshot?.truncated?' · Limited to 1,000':''}`}{updated!==null&&` · Updated ${new Date(updated).toLocaleTimeString()}`}{interval!=='0'&&(action||busy?' · Auto refresh paused':' · Auto refresh on')}</footer>
 </section>;
}
