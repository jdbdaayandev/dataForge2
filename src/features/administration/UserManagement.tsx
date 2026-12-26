import { useEffect, useState } from 'react';
import { Button, Input, IconButton } from '../../components/ui';
import { EmptyState, Feedback } from '../../components/ui/Feedback';
import { Plus, RefreshCw, UserRound, KeyRound, Pencil, Trash2, Shield } from 'lucide-react';
import AccountPrivileges from './AccountPrivileges';
import CreateAccount from './CreateAccount';
import ChangePassword from './ChangePassword';
import ModifyAccount from './ModifyAccount';
import './create-account.css';
import { executeQuery } from '../query/query.service';

type Account = { user: string; host: string };
const supported=(a:Account)=>/^[A-Za-z0-9_-]{1,16}$/.test(a.user)&&/^[A-Za-z0-9.\-_:%]{1,60}$/.test(a.host);
export default function UserManagement({connectionId}:{connectionId:string}) {
 const [privileges,setPrivileges]=useState<Account|null>(null);
 const [modifying,setModifying]=useState<{account:Account;mode:'rename'|'delete'}|null>(null);
 const [changing,setChanging]=useState<Account|null>(null);
 const [notice,setNotice]=useState('');
 const [creating,setCreating]=useState(false);
 const [current,setCurrent]=useState('');
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [search,setSearch]=useState('');
 const [revision,setRevision]=useState(0);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState(false);
 const [truncated,setTruncated]=useState(false);
 useEffect(()=>{
  let active=true;
  setLoading(true);setError(false);setCurrent('');setAccounts([]);setTruncated(false);
  void executeQuery({connectionId,database:null,sql:'SELECT CAST(User AS CHAR CHARACTER SET utf8mb4) AS User, CAST(Host AS CHAR CHARACTER SET utf8mb4) AS Host FROM mysql.user ORDER BY User, Host',resultLimit:10000,timeoutSeconds:15}).then(async result=>{
   if(!active)return;
   const rows:Account[]=[];
   for(const row of result.rows){const [user,host]=row;if(user?.kind==='text'&&host?.kind==='text')rows.push({user:user.value,host:host.value});}
   if(rows.length!==result.rows.length) throw new Error("Unexpected account metadata encoding");
   setAccounts(rows);setTruncated(result.truncated);
   try { const identity=await executeQuery({connectionId,database:null,sql:"SELECT CURRENT_USER()",resultLimit:1,timeoutSeconds:15}); const cell=identity.rows[0]?.[0]; if(active&&cell?.kind==='text')setCurrent(cell.value); } catch { /* Keep destructive actions disabled if identity cannot be verified. */ }
  }).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[connectionId,revision]);
 const isCurrent=(a:Account)=>current===`${a.user}@${a.host}`;
 const needle=search.trim().toLowerCase();
 const visible=accounts.filter(a=>`${a.user}@${a.host}`.toLowerCase().includes(needle));
 return <section className="hex-admin-users" aria-busy={loading}>
  <div className="hex-admin-heading"><h2>User management</h2></div><div className="hex-admin-user-toolbar"><Button size="compact" variant="primary" disabled={loading} onClick={()=>setCreating(true)}><Plus size={14}/>New user</Button><Button size="compact" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={14}/>Refresh</Button><Input aria-label="Search accounts" placeholder="Search user or host" value={search} onChange={e=>setSearch(e.target.value)}/></div>
  {loading || error || !visible.length ? <div className="hex-admin-account-table" style={{display:'flex',flexDirection:'column',justifyContent:'center'}}>
   {loading ? <EmptyState loading title="Loading accounts…"/> : error ? <EmptyState tone="error" title="Unable to load accounts" description="Check the connection and permission to read mysql.user." onRetry={()=>setRevision(v=>v+1)}/> : accounts.length ? <EmptyState title="No matching accounts" description="Try another username or host." action={<Button size="compact" variant="outline" onClick={()=>setSearch('')}>Clear search</Button>}/> : <EmptyState title="No accounts returned" description="No database accounts were returned by the server." onRetry={()=>setRevision(v=>v+1)}/>}
  </div> : <>
   <div className="hex-admin-account-table"><table><thead><tr><th scope="col">User</th><th scope="col">Host</th><th scope="col">Actions</th></tr></thead><tbody>{visible.map(a=><tr key={JSON.stringify([a.user,a.host])}><td><span className="hex-admin-account-name"><UserRound size={14}/>{a.user||'(anonymous)'}{isCurrent(a)&&<small className="hex-admin-current">Current account</small>}</span></td><td>{a.host}</td><td><div className="hex-admin-account-actions"><IconButton label="Privileges" disabled={!supported(a)} onClick={()=>setPrivileges(a)}><Shield size={14}/></IconButton><IconButton label="Change password" disabled={!supported(a)} onClick={()=>{setNotice('');setChanging(a);}}><KeyRound size={14}/></IconButton><IconButton label="Rename" disabled={!supported(a)||!current||isCurrent(a)} onClick={()=>setModifying({account:a,mode:'rename'})}><Pencil size={14}/></IconButton><IconButton label="Delete" disabled={!supported(a)||!current||isCurrent(a)} onClick={()=>setModifying({account:a,mode:'delete'})}><Trash2 size={14}/></IconButton></div></td></tr>)}</tbody></table></div>
  </>}
  <footer className="hex-admin-footer" role="status">{loading?"Loading…":error?"Account inventory unavailable":`${visible.length} of ${accounts.length} accounts${truncated?" · Result limited":""}`}</footer>
  {notice&&<Feedback tone="success">{notice}</Feedback>}
  {privileges&&<AccountPrivileges key={JSON.stringify([connectionId,privileges])} connectionId={connectionId} account={privileges} onClose={()=>setPrivileges(null)}/>}
  {modifying&&<ModifyAccount connectionId={connectionId} {...modifying} onClose={()=>setModifying(null)} onDone={()=>{setModifying(null);setNotice('Account updated.');setRevision(v=>v+1);}} onUncertain={()=>{setRevision(v=>v+1);}}/>}
  {changing&&<ChangePassword connectionId={connectionId} account={changing} onClose={()=>setChanging(null)} onChanged={()=>{setChanging(null);setNotice('Password changed. Update saved connection credentials if applicable.');}}/>}
  {creating&&<CreateAccount connectionId={connectionId} onClose={()=>setCreating(false)} onCreated={()=>{setCreating(false);setRevision(v=>v+1);}}/>}
 </section>;
}
