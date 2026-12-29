import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import { executeQuery } from '../query/query.service';
import type { Connection } from '../explorer/connectionStore';
import './administration.css';
import { Server, Users, RefreshCw, Activity, SlidersHorizontal, Gauge, ChartLine, Database, Wrench } from 'lucide-react';
import UserManagement from './UserManagement';
import ProcessMonitor from './ProcessMonitor';
import ServerVariables from './ServerVariables';
import ServerStatus from './ServerStatus';
import PerformanceDashboard from './PerformanceDashboard';
import Maintenance from './Maintenance';
import StorageAnalysis from './StorageAnalysis';
import InnodbDiagnostics from './InnodbDiagnostics';

type Snapshot = { version: string; account: string; hostname: string; uptime: string; threads_connected: string; threads_running: string; max_connections: string };
const empty: Snapshot = {version:'—',account:'—',hostname:'—',uptime:'—',threads_connected:'—',threads_running:'—',max_connections:'—'};
const labels: Record<keyof Snapshot,string> = {version:'Server version',account:'Authenticated account',hostname:'Server hostname',uptime:'Uptime (seconds)',threads_connected:'Connected threads',threads_running:'Running threads',max_connections:'Maximum connections'};
export default function AdministrationWorkspace({connection,onOpenQuery}:{connection:Connection;onOpenQuery:(connectionId:string,database:string|null,sql?:string)=>void}) {
 const [section,setSection]=useState<'overview'|'users'|'processes'|'variables'|'status'|'performance'|'innodb'|'maintenance'|'storage'>('overview');
 const [snapshot,setSnapshot]=useState<Snapshot>(empty);
 const [revision,setRevision]=useState(0);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  setLoading(true);setError('');
  const read=async(sql:string)=>{
   const result=await executeQuery({connectionId:connection.id,database:null,sql,resultLimit:100,timeoutSeconds:10});
   return result.rows.map(row=>row.map(cell=>cell.kind==='null'?'—':cell.value));
  };
  void (async()=>{
   try {
    const [identity,status,variables]=await Promise.all([read('SELECT VERSION(), CURRENT_USER(), @@hostname'),read("SHOW GLOBAL STATUS WHERE Variable_name IN ('Uptime','Threads_connected','Threads_running')"),read("SHOW GLOBAL VARIABLES LIKE 'max_connections'")]);
    const values=new Map(status.map(row=>[row[0]?.toLowerCase(),row[1]]));
    if(active)setSnapshot({version:identity[0]?.[0]??'—',account:identity[0]?.[1]??'—',hostname:identity[0]?.[2]??'—',uptime:values.get('uptime')??'—',threads_connected:values.get('threads_connected')??'—',threads_running:values.get('threads_running')??'—',max_connections:variables[0]?.[1]??'—'});
   } catch(e) {if(active)setError(e instanceof Error?e.message:String(e));}
   finally {if(active)setLoading(false);}
  })();
  return ()=>{active=false;};
 },[connection.id,revision]);
 return <section className="hex-admin" aria-label="Database Administration">
 <aside className="hex-admin-sidebar"><div className="hex-admin-server"><Server size={16}/><div><strong>{connection.name}</strong><small>{connection.host}:{connection.port}</small></div></div>
 <nav className="hex-admin-nav" aria-label="Administration sections">
 <Button variant="ghost" aria-pressed={section==='overview'} onClick={()=>setSection('overview')}><Server size={15}/>Overview</Button>
 <Button variant="ghost" aria-pressed={section==='users'} onClick={()=>setSection('users')}><Users size={15}/>Users</Button>
 <Button variant="ghost" aria-pressed={section==='processes'} onClick={()=>setSection('processes')}><Activity size={15}/>Processes</Button>
 <Button variant="ghost" aria-pressed={section==='variables'} onClick={()=>setSection('variables')}><SlidersHorizontal size={15}/>Server Variables</Button>
 <Button variant="ghost" aria-pressed={section==='status'} onClick={()=>setSection('status')}><Gauge size={15}/>Server Status</Button>
 <Button variant="ghost" aria-pressed={section==='performance'} onClick={()=>setSection('performance')}><ChartLine size={15}/>Performance</Button>
 <Button variant="ghost" aria-pressed={section==='innodb'} onClick={()=>setSection('innodb')}><Database size={15}/>InnoDB Diagnostics</Button>
 <Button variant="ghost" aria-pressed={section==='maintenance'} onClick={()=>setSection('maintenance')}><Wrench size={15}/>Maintenance</Button>
 <Button variant="ghost" aria-pressed={section==='storage'} onClick={()=>setSection('storage')}><Database size={15}/>Storage Analysis</Button>
 </nav></aside>
 <div className="hex-admin-content">{section==='storage'?<StorageAnalysis key={connection.id} connectionId={connection.id}/>:section==='maintenance'?<Maintenance key={connection.id} connectionId={connection.id}/>:section==='innodb'?<InnodbDiagnostics key={connection.id} connectionId={connection.id}/>:section==='users'?<UserManagement key={connection.id} connectionId={connection.id}/>:section==='processes'?<ProcessMonitor key={connection.id} connectionId={connection.id}/>:section==='variables'?<ServerVariables key={connection.id} connectionId={connection.id}/>:section==='status'?<ServerStatus key={connection.id} connectionId={connection.id}/>:section==='performance'?<PerformanceDashboard key={connection.id} connectionId={connection.id} onOpenQuery={onOpenQuery}/>:<section className="hex-admin-users" aria-busy={loading}>
 <div className="hex-admin-heading"><h2>Server overview</h2><Button size="compact" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={14}/>Refresh</Button></div>
 {loading&&<p role="status">Loading server statistics…</p>}{error&&<p role="alert">Unable to refresh server overview: {error}</p>}
 <div className="hex-admin-account-table"><table><thead><tr><th>Property</th><th>Value</th></tr></thead><tbody>{(Object.keys(labels) as (keyof Snapshot)[]).map(key=><tr key={key}><td>{labels[key]}</td><td>{snapshot[key]}</td></tr>)}</tbody></table></div>
 <footer className="hex-admin-footer">Point-in-time server statistics · Read-only</footer></section>}</div></section>;
}
