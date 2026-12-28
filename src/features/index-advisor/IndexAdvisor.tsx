import { useEffect, useRef, useState } from 'react';
import { loadIndexMetadata } from './index-query';
import { analyzeSnapshot, type IndexSnapshot } from './index-metadata';
import type { IndexFinding } from './index-engine';
import './index-advisor.css';

export default function IndexAdvisor({connectionNames,onClose}: {connectionNames:Record<string,string>;onClose:()=>void}) {
 const dialog=useRef<HTMLDialogElement>(null), active=useRef(false), pending=useRef(false);
 const [connection,setConnection]=useState(''), [schema,setSchema]=useState(''), [table,setTable]=useState('');
 const [snapshot,setSnapshot]=useState<IndexSnapshot|null>(null), [findings,setFindings]=useState<IndexFinding[]>([]);
 const [columns,setColumns]=useState<string[]>([]), [busy,setBusy]=useState(false), [error,setError]=useState('');
 useEffect(()=>{active.current=true; if(!dialog.current?.open) dialog.current?.showModal(); return ()=>{active.current=false;};},[]);
 const reset=()=>{setSnapshot(null);setFindings([]);setColumns([]);setError('');};
 const load=async()=>{if(pending.current||!connection||!schema.trim()||!table.trim())return; pending.current=true;setBusy(true);reset();try{const data=await loadIndexMetadata(connection,schema,table);const result=analyzeSnapshot(data);if(active.current){setSnapshot(data);setFindings(result);}}catch{if(active.current)setError('Unable to analyze metadata. Check connection, table name and permissions.');}finally{pending.current=false;if(active.current)setBusy(false);}};
 const analyze=()=>{if(!snapshot)return;try{setFindings(analyzeSnapshot(snapshot,columns.length?[{columns,reason:'Manually selected candidate columns.'}]:[]));setError('');}catch{setError('Unable to analyze candidate columns.');}};
 return <dialog ref={dialog} className="ia-dialog" onCancel={e=>{e.preventDefault();onClose();}}>
 <header><h2>Smart Index Advisor</h2><button onClick={onClose} aria-label="Close">×</button></header>
 <main><p>Read-only metadata analysis. Findings require review before any index changes.</p>
 <form onSubmit={e=>{e.preventDefault();void load();}} className="ia-controls">
 <label>Connection<select required disabled={busy} value={connection} onChange={e=>{reset();setConnection(e.target.value);}}><option value="">Select connection</option>{Object.entries(connectionNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <label>Database<input required maxLength={64} disabled={busy} value={schema} onChange={e=>{reset();setSchema(e.target.value);}}/></label>
 <label>Table<input required maxLength={64} disabled={busy} value={table} onChange={e=>{reset();setTable(e.target.value);}}/></label><button disabled={busy||!connection||!schema.trim()||!table.trim()}>{busy?'Collecting…':'Analyze indexes'}</button></form>
 {error&&<p role="alert">{error}</p>}
 {snapshot&&<><div className="ia-summary">{snapshot.indexes.length} supported indexes · {snapshot.foreignKeys.length} foreign keys · {findings.length} findings</div>
 {snapshot.unsupported.length>0&&<p>Excluded unsupported indexes: {snapshot.unsupported.join(', ')}</p>}
 <section><h3>Existing indexes</h3><div className="ia-scroll"><table><thead><tr><th>Name</th><th>Columns</th><th>Type</th><th>Properties</th></tr></thead><tbody>{snapshot.indexes.map(i=><tr key={i.name}><td>{i.name}</td><td>{i.parts.map(p=>`${p.column}${p.prefixLength===null?'':`(${p.prefixLength})`} ${p.direction}`).join(', ')}</td><td>{i.type}</td><td>{[i.primary?'Primary':i.unique?'Unique':'Non-unique',i.visible?'Visible':'Invisible'].join(' · ')}</td></tr>)}</tbody></table></div></section>
 <section><h3>Candidate columns</h3><p>Select columns in index order. This is a manual candidate, not workload analysis.</p><div className="ia-columns">{snapshot.columns.map(c=><label key={c}><input type="checkbox" checked={columns.includes(c)} disabled={!columns.includes(c)&&columns.length>=32} onChange={e=>setColumns(prev=>e.target.checked?[...prev,c]:prev.filter(x=>x!==c))}/>{c}</label>)}</div><p>Order: {columns.join(' → ')||'None'}</p><button onClick={analyze}>Review candidate</button></section>
 <section><h3>Recommendations</h3>{findings.length?findings.map((f,i)=><article key={i}><strong>{f.kind} · {f.index??f.columns.join(', ')}</strong>{f.coveredBy&&<p>Covered by: {f.coveredBy}</p>}<p>{f.message}</p></article>):<p>No findings under the supported rules. This does not establish optimal indexing.</p>}</section></>}
 </main></dialog>;
}
