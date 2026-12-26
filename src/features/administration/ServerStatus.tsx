import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw } from 'lucide-react';
import { Button, Input, Select } from '../../components/ui';
import { EmptyState } from '../../components/ui/Feedback';
import './server-variables.css';
import './server-status.css';

type StatusRow = { name: string; value: string };
export default function ServerStatus({connectionId}:{connectionId:string}) {
 const [scope,setScope]=useState('global');
 const [search,setSearch]=useState('');
 const [revision,setRevision]=useState(0);
 const [snapshot,setSnapshot]=useState<{scope:string;rows:StatusRow[]}|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState(false);
 useEffect(()=>{
  let active=true;
  setLoading(true);setError(false);
  void invoke<StatusRow[]>('database_server_status',{connectionId,scope}).then(rows=>{
   if(active)setSnapshot({scope,rows:rows.sort((a,b)=>a.name.localeCompare(b.name))});
  }).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[connectionId,scope,revision]);
 const rows=snapshot?.scope===scope?snapshot.rows:[];
 const needle=search.trim().toLowerCase();
 const visible=rows.filter(row=>row.name.toLowerCase().includes(needle)||row.value.toLowerCase().includes(needle));
 const metrics = new Map(rows.map(row=>[row.name.toLowerCase(),row.value]));
 const summary = [['Uptime (seconds)','uptime'],['Queries','queries'],['Connected threads','threads_connected'],['Running threads','threads_running'],['Bytes received','bytes_received'],['Bytes sent','bytes_sent'],['Temporary tables','created_tmp_tables'],['Disk temporary tables','created_tmp_disk_tables']];
 const refresh=()=>setRevision(v=>v+1);
 return <section className="hex-admin-users hex-server-variables" aria-busy={loading}>
  <div className="hex-admin-heading"><h2>Server status</h2></div>
  <div className="hex-admin-user-toolbar"><Button size="compact" disabled={loading} onClick={refresh}><RefreshCw size={14}/>Refresh</Button><Select size="compact" label="Status scope" value={scope} options={[{value:'global',label:'Global status'},{value:'session',label:'Session status'}]} onChange={value=>{setLoading(true);setError(false);setScope(value);}}/><Input aria-label="Search status" placeholder="Search name or value" value={search} onChange={e=>setSearch(e.target.value)}/></div>
  <div className="hex-variable-note">{scope==='global'?'Server-wide cumulative counters and current gauges.':'Values from the pooled inspection session, not necessarily your query editor session.'} Read-only. Counters may reset after server restart or administrative reset.</div>
  {scope==='global'&&rows.length>0&&<div className="hex-status-summary">{summary.map(([label,key])=><div key={key}><small>{label}</small><strong>{metrics.get(key)??'—'}</strong></div>)}</div>}
  {error&&rows.length>0&&<div className="hex-variable-note" role="alert">Refresh failed. Showing the previous snapshot.</div>}
  {visible.length>0?<div className="hex-variable-table"><table><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>{visible.map(row=><tr key={row.name}><td>{row.name}</td><td>{row.value===''?<span className="hex-variable-empty-value">(empty)</span>:row.value}</td></tr>)}</tbody></table></div>:<div className="hex-variable-empty">{loading?<EmptyState loading title="Loading server status…"/>:error?<EmptyState tone="error" title="Unable to load status" description="Check connection and server permissions." onRetry={refresh}/>:rows.length?<EmptyState title="No matching metrics" action={<Button size="compact" onClick={()=>setSearch('')}>Clear search</Button>}/>:<EmptyState title="No metrics returned" onRetry={refresh}/>}</div>}
  <footer className="hex-admin-footer" role="status">{loading?'Refreshing…':error?'Refresh failed':`${visible.length} of ${rows.length} metrics`} · Read-only</footer>
 </section>;
}
