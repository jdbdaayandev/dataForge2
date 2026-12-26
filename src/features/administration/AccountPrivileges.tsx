import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw, Shield } from 'lucide-react';
import { Button, Dialog, Input } from '../../components/ui';
import { EmptyState, Feedback } from '../../components/ui/Feedback';
import './account-privileges.css';

type Privilege = {scope:string;schema:string|null;table:string|null;column:string|null;privilege:string;grantable:string};
type Props = {connectionId:string;account:{user:string;host:string};onClose:()=>void};
export default function AccountPrivileges({connectionId,account,onClose}:Props){
 const [rows,setRows]=useState<Privilege[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [search,setSearch]=useState('');
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  let active=true;
  setLoading(true);setError('');setRows([]);
  void invoke<Privilege[]>('database_account_privileges',{connectionId,user:account.user,host:account.host}).then(result=>{if(active)setRows(result);}).catch(e=>{if(active)setError(typeof e==='string'?e:'Unable to inspect privileges.');}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[connectionId,account.user,account.host,revision]);
 const visible=rows.filter(row=>Object.values(row).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 return <Dialog open title="Account privileges" icon={<Shield/>} onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
  <section className="hex-account-privileges" aria-busy={loading}>
   <strong>{account.user}@{account.host}</strong>
   <Feedback tone="info">Read-only direct grants visible to the connected account. Roles, routine privileges and effective permissions may not be represented.</Feedback>
   <div className="hex-privilege-toolbar"><Input aria-label="Search privileges" placeholder="Search privileges" value={search} onChange={e=>setSearch(e.target.value)}/><Button size="compact" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={14}/>Refresh</Button></div>
   <div className="hex-privilege-grid">
    {loading?<EmptyState loading title="Loading privileges…"/>:error?<EmptyState tone="error" title="Unable to inspect privileges" description={error} onRetry={()=>setRevision(v=>v+1)}/>:!visible.length?<EmptyState title={rows.length?'No matching privileges':'No visible privileges'} description={rows.length?'Try a different search.':'This does not prove the account has no permissions.'} action={rows.length?<Button size="compact" onClick={()=>setSearch('')}>Clear search</Button>:undefined}/>:<table><thead><tr>{['Scope','Object','Privilege','Grantable'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{visible.map((row,i)=><tr key={i}><td>{row.scope}</td><td>{[row.schema,row.table,row.column].filter(v=>v!==null).join('.')||'All objects'}</td><td>{row.privilege}</td><td>{row.grantable}</td></tr>)}</tbody></table>}
   </div>
   <footer role="status">{loading?'Loading…':error?'Inspection unavailable':`${visible.length} of ${rows.length} visible privileges`}</footer>
  </section>
 </Dialog>;
}
