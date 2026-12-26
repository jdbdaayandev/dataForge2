import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw, Shield, Pencil, List, Check, X } from 'lucide-react';
import { Button, Checkbox, Dialog, Input, IconButton } from '../../components/ui';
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
 const [editing,setEditing]=useState(false);
 const [scope,setScope]=useState<"global"|"database"|"table"|"column">("global");
 const [schema,setSchema]=useState("");
 const [table,setTable]=useState("");
 const [column,setColumn]=useState("");
 const validColumn=/^[A-Za-z0-9_-]{1,64}$/.test(column);
 const tableScope=scope==='table'||scope==='column';
 const validTable=/^[A-Za-z0-9_-]{1,64}$/.test(table);
 const validSchema=(tableScope?/^[A-Za-z0-9_-]{1,64}$/:/^[A-Za-z0-9-]{1,64}$/).test(schema)&&!["mysql","information_schema","performance_schema","sys"].includes(schema.toLowerCase());
 const [choice,setChoice]=useState<{privilege:string;grant:boolean}|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const editable=scope==='column'?['SELECT','INSERT','UPDATE','REFERENCES']:scope==='table'?['SELECT','INSERT','UPDATE','DELETE','CREATE','DROP','ALTER','INDEX','REFERENCES','CREATE VIEW','SHOW VIEW','TRIGGER']:['SELECT','INSERT','UPDATE','DELETE','CREATE','DROP','ALTER','INDEX','CREATE VIEW','SHOW VIEW','TRIGGER','EXECUTE','CREATE ROUTINE','ALTER ROUTINE','CREATE TEMPORARY TABLES','LOCK TABLES','REFERENCES','EVENT'];
 const granted=new Set(rows.filter(r=>scope==='global'?r.scope==='Global':scope==='database'?r.scope==='Database'&&r.schema===schema:r.scope===(scope==='column'?'Column':'Table')&&r.schema===schema&&r.table===table&&(scope!=='column'||r.column===column)).map(r=>r.privilege));
 async function apply(){
  if(!choice||busy||loading||error||(scope!=='global'&&!validSchema)||(tableScope&&!validTable)||(scope==='column'&&!validColumn))return;
  setBusy(true);setNotice('');
  try {await invoke(scope==='global'?'database_change_global_privilege':scope==='database'?'database_change_schema_privilege':scope==='table'?'database_change_table_privilege':'database_change_column_privilege',{connectionId,user:account.user,host:account.host,...choice,...(scope!=='global'?{schema}:{}),...(tableScope?{table}:{}),...(scope==='column'?{column}:{}),confirmed:true});setNotice('Change submitted successfully. Review refreshed privileges.');}
  catch(e){setNotice(typeof e==='string'?e:'Outcome unknown. Review refreshed privileges before retrying.');}
  finally{setChoice(null);setLoading(true);setRevision(v=>v+1);setBusy(false);}
 }

 useEffect(()=>{
  let active=true;
  setLoading(true);setError('');setRows([]);
  void invoke<Privilege[]>('database_account_privileges',{connectionId,user:account.user,host:account.host}).then(result=>{if(active)setRows(result);}).catch(e=>{if(active)setError(typeof e==='string'?e:'Unable to inspect privileges.');}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[connectionId,account.user,account.host,revision]);
 const visible=rows.filter(row=>Object.values(row).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 return <Dialog open size="compact" title={editing?"Edit account privileges":"Account privileges"} icon={<Shield/>} onClose={()=>{if(!busy)onClose();}} footer={<>{editing&&choice&&<><Button disabled={busy} onClick={()=>setChoice(null)}>Discard</Button><Button variant="primary" disabled={busy||loading||!!error} onClick={()=>void apply()}>{busy?"Applying…":"Confirm change"}</Button></>}<Button disabled={busy} onClick={onClose}>Close</Button></>}>
  <section className="hex-account-privileges" data-view={editing?"edit":"inspect"} aria-busy={loading}>
   <strong>{account.user}@{account.host}</strong>
   <p className="hex-privilege-hint">Direct grants only; inherited and routine privileges may not be shown.</p>
   <div className="hex-privilege-toolbar"><Button size="compact" disabled={busy||(!editing&&(loading||!!error))} onClick={()=>{setEditing(v=>!v);setChoice(null);}}>{editing?<List size={14}/>:<Pencil size={14}/>} {editing?'Inspect privileges':'Edit privileges'}</Button></div>
   {notice&&<Feedback tone="info">{notice}</Feedback>}
   {editing&&(loading?<EmptyState loading title="Loading privileges…"/>:error?<EmptyState tone="error" title="Unable to inspect privileges" description={error} onRetry={()=>setRevision(v=>v+1)}/>:<>
    <div className="hex-privilege-toolbar"><Button disabled={busy} variant={scope==='global'?'primary':'outline'} onClick={()=>{setScope('global');setChoice(null);}}>Global</Button><Button disabled={busy} variant={scope==='database'?'primary':'outline'} onClick={()=>{setScope('database');setChoice(null);}}>Database</Button><Button disabled={busy} variant={scope==='table'?'primary':'outline'} onClick={()=>{setScope('table');setChoice(null);}}>Table</Button><Button disabled={busy} variant={scope==='column'?'primary':'outline'} onClick={()=>{setScope('column');setChoice(null);}}>Column</Button></div>
    {scope!=='global'&&<Input aria-label="Database name" placeholder="Database name" value={schema} disabled={busy} onChange={e=>{setSchema(e.target.value);setChoice(null);}}/>}
    {tableScope&&<Input aria-label="Table name" placeholder="Table name" value={table} disabled={busy} onChange={e=>{setTable(e.target.value);setChoice(null);}}/>}
    {scope==='column'&&<Input aria-label="Column name" placeholder="Column name" value={column} disabled={busy} onChange={e=>{setColumn(e.target.value);setChoice(null);}}/>}
    <Feedback tone="info">{scope==='global'?'Global permissions affect every database.':scope==='column'?'Enter exact database, table and column names (letters, digits, underscores or hyphens). Broader grants may still allow access.':scope==='table'?'Enter exact database and table names (letters, digits, underscores or hyphens). System databases are excluded.':'Enter an existing database name (letters, digits or hyphens only). System databases are excluded.'} Unchecked means no visible direct grant, not necessarily denied. One change at a time.</Feedback>
    <div className="hex-global-options">{editable.map(privilege=><Checkbox key={privilege} label={privilege} checked={choice?.privilege===privilege?choice.grant:granted.has(privilege)} disabled={busy||(!!choice&&choice.privilege!==privilege)||(scope!=='global'&&!validSchema)||(tableScope&&!validTable)||(scope==='column'&&!validColumn)} onChange={e=>setChoice(e.target.checked===granted.has(privilege)?null:{privilege,grant:e.target.checked})}/>)}</div>
    {choice&&<Feedback tone="info">Confirm {choice.grant?'GRANT':'REVOKE'} {choice.privilege} ON {scope==='global'?'*.*':scope==='database'?`${schema}.*`:scope==='column'?`${schema}.${table}.${column}`:`${schema}.${table}`} for {account.user}@{account.host}.</Feedback>}
   </>)}
   {!editing&&<>
   <div className="hex-privilege-toolbar"><Input aria-label="Search privileges" placeholder="Search privileges" value={search} onChange={e=>setSearch(e.target.value)}/><IconButton label="Refresh privileges" disabled={loading||busy} onClick={()=>{setChoice(null);setRevision(v=>v+1);}}><RefreshCw size={14}/></IconButton></div>
   <div className="hex-privilege-grid" tabIndex={0} role="region" aria-label="Privilege table">
    {loading?<EmptyState loading title="Loading privileges…"/>:error?<EmptyState tone="error" title="Unable to inspect privileges" description={error} onRetry={()=>setRevision(v=>v+1)}/>:!visible.length?<EmptyState title={rows.length?'No matching privileges':'No visible privileges'} description={rows.length?'Try a different search.':'This does not prove the account has no permissions.'} action={rows.length?<Button size="compact" onClick={()=>setSearch('')}>Clear search</Button>:undefined}/>:<table><thead><tr>{['Scope','Object','Privilege','Grantable'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{visible.map((row,i)=><tr key={i}><td>{row.scope}</td><td>{[row.schema,row.table,row.column].filter(v=>v!==null).join('.')||'All objects'}</td><td>{row.privilege}</td><td><span className="hex-privilege-grantable">{row.grantable==='YES'?<Check size={13}/>:<X size={13}/>} {row.grantable}</span></td></tr>)}</tbody></table>}
   </div>
   <footer role="status">{loading?'Loading…':error?'Inspection unavailable':`${visible.length} of ${rows.length} visible privileges`}</footer>
   </>}
  </section>
 </Dialog>;
}
