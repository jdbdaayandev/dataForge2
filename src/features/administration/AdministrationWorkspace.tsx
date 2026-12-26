import { useEffect, useState } from 'react';
import { Button, Dialog } from '../../components/ui';
import { executeQuery } from '../query/query.service';
import type { Connection } from '../explorer/connectionStore';
import './administration.css';
import UserManagement from './UserManagement';

type Snapshot = { version: string; account: string; hostname: string; uptime: string; threads_connected: string; threads_running: string; max_connections: string };
const empty: Snapshot = {version:'—',account:'—',hostname:'—',uptime:'—',threads_connected:'—',threads_running:'—',max_connections:'—'};
const labels: Record<keyof Snapshot,string> = {version:'Server version',account:'Authenticated account',hostname:'Server hostname',uptime:'Uptime (seconds)',threads_connected:'Connected threads',threads_running:'Running threads',max_connections:'Maximum connections'};
export default function AdministrationWorkspace({connection,onClose}:{connection:Connection;onClose:()=>void}) {
 const [section,setSection]=useState<'overview'|'users'>('overview');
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
 return <Dialog open onClose={onClose} title="Database Administration" size="wide" footer={<><Button disabled={loading || section==='users'} onClick={()=>setRevision(v=>v+1)}>Refresh</Button><Button onClick={onClose}>Close</Button></>}>
 <section className="hex-admin" aria-busy={section==='overview' && loading}><header><h2>{connection.name}</h2><p>{connection.host}:{connection.port} · Read-only server overview</p></header>
 <nav className="hex-admin-nav" aria-label="Administration sections"><Button onClick={()=>setSection('overview')} aria-pressed={section==='overview'}>Overview</Button><Button onClick={()=>setSection('users')} aria-pressed={section==='users'}>Users</Button></nav>
 {section==='users'?<UserManagement key={connection.id} connectionId={connection.id}/>:<>
 {loading&&<p role="status">Loading server statistics…</p>}{error&&<p role="alert">Unable to refresh server overview: {error}</p>}
 <dl className="hex-admin-grid">{(Object.keys(labels) as (keyof Snapshot)[]).map(key=><div key={key}><dt>{labels[key]}</dt><dd>{snapshot[key]}</dd></div>)}</dl>
 <p>Statistics are point-in-time server values. Access depends on the connected database account. No server settings are modified.</p></>}</section></Dialog>;
}
