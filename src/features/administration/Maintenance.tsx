import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw, Wrench, List, CircleCheck, TriangleAlert, Database, Table2, ChartNoAxesCombined, ShieldCheck, Settings2, Info, Play } from 'lucide-react';
import { Button, Checkbox, Dialog, Input, Select } from '../../components/ui';
import { MultiSelect } from '../../components/ui/MultiSelect';
import { EmptyState, Feedback } from '../../components/ui/Feedback';
import './server-variables.css';
import './maintenance.css';
type TableInfo={schema:string;name:string;engine:string};
type Outcome={table:string;messages:string[][];error:string|null};
const options=['analyze','check','optimize','repair'].map(value=>({value,label:value[0].toUpperCase()+value.slice(1)+' table'}));
const messages: Record<string, {confirm:string; success:string}> = {
 analyze: {confirm:'Update optimizer statistics for the selected tables to improve query execution planning.', success:'Optimizer statistics were updated for the selected tables.'},
 check: {confirm:'Inspect the selected tables for structural errors and integrity issues.', success:'The selected tables passed the requested checks.'},
 optimize: {confirm:'Optimize storage and index organization for the selected tables.', success:'The server reported successful optimization of the selected tables.'},
 repair: {confirm:'Attempt to repair the selected tables. Ensure a verified backup is available before proceeding.', success:'The server reported successful repair of the selected tables.'},
};
const presentation: Record<string,{title:string;subtitle:string;done:string;icon:typeof Wrench}>={
 analyze:{title:'Analyze tables',subtitle:'Query optimizer statistics',done:'Analysis completed',icon:ChartNoAxesCombined},
 check:{title:'Check tables',subtitle:'Table integrity inspection',done:'Checks completed',icon:ShieldCheck},
 optimize:{title:'Optimize tables',subtitle:'Storage and index organization',done:'Optimization completed',icon:Settings2},
 repair:{title:'Repair tables',subtitle:'Storage engine recovery',done:'Repair completed',icon:Wrench},
};
const key=(t:TableInfo)=>JSON.stringify([t.schema,t.name]);
export default function Maintenance({connectionId}:{connectionId:string}){
 const [tables,setTables]=useState<TableInfo[]>([]),[selected,setSelected]=useState<string[]>([]),[action,setAction]=useState('analyze'),[search,setSearch]=useState(''),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(''),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[results,setResults]=useState<Outcome[]>([]),[notice,setNotice]=useState(''),[reportOpen,setReportOpen]=useState(false),[reportAction,setReportAction]=useState(''),[requested,setRequested]=useState(0);
 const [databaseFilter,setDatabaseFilter]=useState<string[]|null>(null);
 const running=useRef(false);
 useEffect(()=>{let active=true;setLoading(true);setError('');setSelected([]);setDatabaseFilter(null);setTables([]);void invoke<TableInfo[]>('database_maintenance_tables',{connectionId}).then(v=>{if(active)setTables(v);}).catch(e=>{if(active)setError(typeof e==='string'?e:'Unable to discover tables.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[connectionId,revision]);
 const databases=Array.from(new Set(tables.map(t=>t.schema))).sort((a,b)=>a.localeCompare(b));
 const included=databaseFilter??databases;
 function changeDatabases(next:string[]|null){setDatabaseFilter(next);setSelected(old=>old.filter(k=>tables.some(t=>key(t)===k&&(next===null||next.includes(t.schema)))));}
 const visible=tables.filter(t=>(databaseFilter===null||databaseFilter.includes(t.schema))&&`${t.schema}.${t.name} ${t.engine}`.toLowerCase().includes(search.toLowerCase()));
 const targets=visible.filter(t=>selected.includes(key(t)));
 function changeSearch(next:string){setSearch(next);setSelected(old=>old.filter(k=>tables.some(t=>key(t)===k&&`${t.schema}.${t.name} ${t.engine}`.toLowerCase().includes(next.toLowerCase()))));}
 const eligible=(t:TableInfo)=>action!=='repair'||['myisam','aria'].includes(t.engine.toLowerCase());
 const visibleEligible=visible.filter(eligible);
 const allVisible=visibleEligible.length>0&&visibleEligible.every(t=>selected.includes(key(t)));
 const someVisible=visibleEligible.some(t=>selected.includes(key(t)));
 const headerCheckbox=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(headerCheckbox.current)headerCheckbox.current.indeterminate=someVisible&&!allVisible;},[someVisible,allVisible,loading,error,visible.length]);
 const toggleVisible=()=>setSelected(old=>allVisible?old.filter(k=>!visibleEligible.some(t=>key(t)===k)):Array.from(new Set([...old,...visibleEligible.map(key)])));
 async function run(){if(!confirm||running.current||!targets.length||targets.some(t=>!eligible(t)))return;running.current=true;setBusy(true);setResults([]);setNotice('');setReportAction(action);setRequested(targets.length);try{const accumulated:Outcome[]=[];for(let i=0;i<targets.length;i+=20){const batch=targets.slice(i,i+20);const data=await invoke<Outcome[]>('database_maintenance_run',{connectionId,action,targets:batch.map(({schema,name})=>({schema,name})),confirmed:true});accumulated.push(...data);setResults([...accumulated]);if(data.length!==batch.length||data.some(r=>r.error||!r.messages.some(m=>m[2]?.toLowerCase()==='status'&&m[3]?.trim().toUpperCase()==='OK')||r.messages.some(m=>['error','warning'].includes(m[2]?.toLowerCase())))){setNotice('Execution stopped after a batch requiring review. Remaining tables were not submitted.');break;}}}catch(e){setNotice(typeof e==='string'?e:'Outcome unknown. Verify server state before retrying.');}finally{running.current=false;setBusy(false);setConfirm(false);setSelected([]);setReportOpen(true);}}
 const okCount=results.filter(r=>!r.error&&r.messages.some(m=>m[2]?.toLowerCase()==='status'&&m[3]?.trim().toUpperCase()==='OK')&&!r.messages.some(m=>['error','warning'].includes(m[2]?.toLowerCase()))).length;
 const OperationIcon=presentation[action].icon;
 const groups=Array.from(new Set(targets.map(t=>t.schema)));
 const allOk=requested>0&&okCount===requested&&results.length===requested;
 return <section className="hex-admin-users hex-maintenance" aria-busy={loading||busy}>
 <div className="hex-admin-heading"><h2>Table maintenance</h2>{requested>0&&<Button size="compact" disabled={busy} onClick={()=>setReportOpen(true)}><List size={14}/>View last results</Button>}</div>
 <div className="hex-admin-user-toolbar"><Button size="compact" disabled={loading||busy} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={14}/>Refresh</Button><Select size="compact" label="Operation" options={options} value={action} onChange={v=>{setAction(v);setSelected([]);}} disabled={busy}/><MultiSelect size="compact" label="Filter databases" options={databases.map(d=>({value:d,label:d}))} value={included} onChange={changeDatabases} allLabel="All databases" placeholder="No databases selected" disabled={busy||loading||!!error}/><Input placeholder="Search tables" aria-label="Search tables" value={search} onChange={e=>changeSearch(e.target.value)} disabled={busy}/><Button variant="primary" disabled={busy||loading||!!error||!targets.length} onClick={()=>setConfirm(true)}>Run ({targets.length})</Button></div>
 <div className="hex-variable-note">Tables are processed in batches of up to 20. Operations may lock tables or rebuild storage. Back up important data first. System schemas and unsupported identifiers are excluded.</div>
 {loading||error||!visible.length?<div className="hex-variable-empty">{loading?<EmptyState loading title="Loading tables…"/>:error?<EmptyState tone="error" title="Unable to load tables" description={error} onRetry={()=>setRevision(v=>v+1)}/>:<EmptyState title="No matching tables"/>}</div>:<div className="hex-variable-table"><table><thead><tr><th><Checkbox ref={headerCheckbox} size="compact" aria-label="Select or unselect all visible eligible tables" checked={allVisible} disabled={busy||!visibleEligible.length} onChange={toggleVisible}/></th><th>Database</th><th>Table</th><th>Engine</th></tr></thead><tbody>{visible.map(t=><tr key={key(t)}><td><Checkbox size="compact" aria-label={`Select ${t.schema}.${t.name}`} checked={selected.includes(key(t))} disabled={busy||!eligible(t)} onChange={e=>setSelected(old=>e.target.checked?[...old,key(t)]:old.filter(k=>k!==key(t)))}/></td><td>{t.schema}</td><td>{t.name}</td><td>{t.engine}</td></tr>)}</tbody></table></div>}
 {reportOpen&&!confirm&&<Dialog open size="wide" title="Maintenance results" icon={<Wrench/>} onClose={()=>setReportOpen(false)} footer={<Button variant="primary" onClick={()=>setReportOpen(false)}>Done</Button>}>
 <div className="hex-maintenance-report">
 <div className="hex-maintenance-summary" role="status" data-ok={allOk}><div className="hex-maintenance-status-icon">{allOk?<CircleCheck size={20}/>:<TriangleAlert size={20}/>}</div><div className="hex-maintenance-summary-copy"><strong>{allOk?presentation[reportAction]?.done:'Maintenance requires review'}</strong><span>{allOk?messages[reportAction]?.success:'Review the server results before retrying.'}</span></div></div>
 <div className="hex-maintenance-counts"><div><strong>{requested}</strong><span>Requested</span></div><div data-success><strong>{okCount}</strong><span>Successful</span></div><div><strong>{Math.max(0,requested-okCount)}</strong><span>Requires review</span></div></div>
 {!allOk&&<Feedback tone="warning">{notice||'Some tables did not report a successful outcome. Review the server messages below before retrying.'}</Feedback>}
 {reportAction==='analyze'&&<p className="hex-maintenance-hint">Review updated estimates in Table Information or index cardinality in SHOW INDEX.</p>}
 <div className="hex-maintenance-results" tabIndex={0} aria-label="Server maintenance messages"><table><thead><tr><th>Table</th><th>Operation</th><th>Type</th><th>Message</th></tr></thead><tbody>{results.flatMap((r,i)=>r.error?[<tr key={i}><td>{r.table}</td><td>{reportAction}</td><td>Error</td><td>{r.error}</td></tr>]:r.messages.length?r.messages.map((m,j)=><tr key={`${i}-${j}`}><td>{r.table}</td><td>{m[1]}</td><td>{m[2]}</td><td><span className="hex-maintenance-message" data-ok={m[2]?.toLowerCase()==='status'&&m[3]?.trim().toUpperCase()==='OK'}>{m[2]?.toLowerCase()==='status'&&m[3]?.trim().toUpperCase()==='OK'&&<CircleCheck size={13}/>} {m[3]}</span></td></tr>):[<tr key={i}><td>{r.table}</td><td>{reportAction}</td><td>Unknown</td><td>No messages returned</td></tr>])}{!results.length&&<tr><td colSpan={4}>No server results returned. Verify server state before retrying.</td></tr>}</tbody></table></div>
 </div></Dialog>}
 <footer className="hex-admin-footer hex-maintenance-selection"><span>{selected.length} selected · {visible.length} visible tables · {included.length} databases</span></footer>
 {confirm&&<Dialog open size="compact" title="Table maintenance" icon={<Wrench/>} onClose={()=>{if(!running.current)setConfirm(false);}} footer={<><Button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</Button><Button variant={action==='repair'?'danger':'primary'} loading={busy} disabled={busy||!targets.length||targets.some(t=>!eligible(t))} onClick={()=>void run()}><Play size={13}/>{action[0].toUpperCase()+action.slice(1)}</Button></>}><div className="hex-maintenance-confirm">
 <div className="hex-maintenance-hero"><div className="hex-maintenance-operation-icon" data-danger={action==='repair'}><OperationIcon size={25}/></div><div><h3>{presentation[action].title}</h3><span>{presentation[action].subtitle}</span></div></div>
 <p>{messages[action]?.confirm}</p>{targets.length>20&&<p>{Math.ceil(targets.length/20)} sequential batches. Execution stops if a batch requires review.</p>}
 <div className="hex-maintenance-targets"><div className="hex-maintenance-target-heading"><Table2 size={15}/><strong>Selected tables</strong><span>{targets.length} selected</span></div><div className="hex-maintenance-target-scroll">{groups.map(schema=><div className="hex-maintenance-group" key={schema}><div className="hex-maintenance-schema"><Database size={14}/><strong>{schema}</strong></div>{targets.filter(t=>t.schema===schema).map(t=><div className="hex-maintenance-target" key={key(t)}><Table2 size={13}/><span>{t.name}</span><small>{t.engine}</small></div>)}</div>)}</div></div>
 <div className="hex-maintenance-advisory"><Info size={16}/><span>Concurrent database access may be temporarily affected. Keep the application connected until completion.</span></div>
 {action==='repair'&&<div className="hex-maintenance-advisory" data-danger role="alert"><TriangleAlert size={16}/><span>Repair may result in data loss on damaged tables. Verify your backup before proceeding.</span></div>}
 </div></Dialog>}
 </section>;
}
