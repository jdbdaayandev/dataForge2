import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw } from 'lucide-react';
import { Button, Input, Select } from '../../components/ui';
import { EmptyState } from '../../components/ui/Feedback';
import './server-variables.css';
import './innodb-diagnostics.css';

type Result = { columns: string[]; rows: string[][]; truncated: boolean };
const options = [
 {value:'transactions',label:'Active transactions'},
 {value:'legacy_waits',label:'Lock waits (MySQL 5.x / MariaDB)'},
 {value:'modern_waits',label:'Lock waits (MySQL 8+) '},
 {value:'engine',label:'Engine status / latest deadlock'},
];
export default function InnodbDiagnostics({connectionId}:{connectionId:string}) {
 const [view,setView]=useState('transactions');
 const [revision,setRevision]=useState(0);
 const [search,setSearch]=useState('');
 const [result,setResult]=useState<Result|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  setLoading(true);setError('');setResult(null);
  void invoke<Result>('database_innodb_diagnostics',{connectionId,view}).then(data=>{if(active)setResult(data);}).catch(e=>{if(active)setError(typeof e==='string'?e:'Unable to load diagnostics.');}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[connectionId,view,revision]);
 const refresh=()=>{setLoading(true);setRevision(v=>v+1);};
 const visible=result?.rows.filter(row=>row.some(cell=>cell.toLowerCase().includes(search.trim().toLowerCase())))??[];
 return <section className="hex-admin-users hex-innodb" aria-busy={loading}>
  <div className="hex-admin-heading"><h2>InnoDB diagnostics</h2></div>
  <div className="hex-admin-user-toolbar"><Button size="compact" disabled={loading} onClick={refresh}><RefreshCw size={14}/>Refresh</Button><Select size="compact" label="Diagnostic view" value={view} options={options} onChange={v=>{setResult(null);setLoading(true);setError('');setSearch('');setView(v);}}/>{view!=='engine'&&<Input aria-label="Search diagnostics" placeholder="Search transactions or locks" value={search} onChange={e=>setSearch(e.target.value)}/>}</div>
  <div className="hex-variable-note">{view==='engine'?'Raw engine status may include sensitive SQL and the most recent recorded deadlock. It is not a complete deadlock history.': 'Point-in-time diagnostic snapshot. Visibility depends on server version and permissions.'} Read-only.</div>
  {result?.truncated&&<div className="hex-variable-note" role="status">Output truncated to the diagnostic limit.</div>}
  {loading||error||!visible.length?<div className="hex-variable-empty">{loading?<EmptyState loading title="Loading diagnostics…"/>:error?<EmptyState tone="error" title="Diagnostics unavailable" description={error} onRetry={refresh}/>:<EmptyState title={result?.rows.length?'No matching records':'No records returned'} description="An empty snapshot does not rule out intermittent contention." onRetry={refresh}/>}</div>:view==='engine'?<div className="hex-innodb-output"><pre>{visible.map(row=>row[2]).join('\n\n')}</pre></div>:<div className="hex-variable-table hex-innodb-table"><table><thead><tr>{result?.columns.map(col=><th key={col}>{col}</th>)}</tr></thead><tbody>{visible.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>}
  <footer className="hex-admin-footer" role="status">{loading?'Refreshing…':error?'Unavailable':view==='engine'?'Engine snapshot':`${visible.length} visible records`} · Read-only</footer>
 </section>;
}
