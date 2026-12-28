import { useEffect, useRef, useState } from 'react';
import { loadSensitiveScan } from './sensitive-query';
import type { ScanReport } from './sensitive-scan';
import './sensitive-detector.css';

export default function SensitiveDetector({connectionNames,onClose}:{connectionNames:Record<string,string>;onClose:()=>void}) {
 const dialog=useRef<HTMLDialogElement>(null), active=useRef(false), pending=useRef(false);
 const [connection,setConnection]=useState(''),[schema,setSchema]=useState(''),[table,setTable]=useState('');
 const [sampling,setSampling]=useState(false),[rows,setRows]=useState(20),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [report,setReport]=useState<ScanReport|null>(null),[filter,setFilter]=useState('all');
 useEffect(()=>{active.current=true;if(!dialog.current?.open)dialog.current?.showModal();return()=>{active.current=false;};},[]);
 function reset(){setReport(null);setError('');setFilter('all');}
 async function scan(){
  if(pending.current||!Object.prototype.hasOwnProperty.call(connectionNames,connection)||!schema.trim()||!table.trim()||(sampling&&(!Number.isInteger(rows)||rows<1||rows>100)))return;
  pending.current=true;setBusy(true);reset();
  try{const result=await loadSensitiveScan({connectionId:connection,schema,table,sampleRows:sampling?rows:0});if(active.current)setReport(result);}
  catch{if(active.current)setError('Scan could not be completed. Check connection, table and permissions.');}
  finally{pending.current=false;if(active.current)setBusy(false);}
 }
 return <dialog ref={dialog} className="sd-dialog" onCancel={e=>{e.preventDefault();onClose();}}>
 <header><h2>Sensitive Data Detector</h2><button type="button" onClick={onClose} aria-label="Close">×</button></header>
 <main><p>Read-only, local classification of potential sensitive data. Findings are heuristic, not proof of privacy compliance.</p>
 <form onSubmit={e=>{e.preventDefault();void scan();}}><fieldset disabled={busy}><div className="sd-controls">
 <label>Connection<select required value={connection} onChange={e=>{setConnection(e.target.value);reset();}}><option value="">Select connection</option>{Object.entries(connectionNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <label>Database<input required maxLength={64} value={schema} onChange={e=>{setSchema(e.target.value);reset();}}/></label>
 <label>Table<input required maxLength={64} value={table} onChange={e=>{setTable(e.target.value);reset();}}/></label></div>
 <p><label><input type="checkbox" checked={sampling} onChange={e=>{setSampling(e.target.checked);reset();}}/> Allow sample-based detection</label></p>
 {sampling&&<><p>Sample values temporarily enter application memory. Only enable for authorized data. Up to 50 eligible columns are sampled; known sensitive columns are skipped.</p><label>Rows per column <input type="number" min={1} max={100} required value={rows} onChange={e=>{setRows(e.target.valueAsNumber);reset();}}/></label></>}
 <p><button type="submit" disabled={!connection||!schema.trim()||!table.trim()}>{busy?'Scanning…':'Run scan'}</button></p></fieldset></form>
 {busy&&<p role="status">Scanning selected table… Closing hides results but does not cancel native requests.</p>}{error&&<p role="alert">{error}</p>}
 {report&&<><h3>{report.schema}.{report.table}</h3><div className="sd-metrics">{[['Columns',report.columns],['Sensitive columns',new Set(report.findings.map(f=>f.column)).size],['Sampled columns',report.sampledColumns],['Unavailable samples',report.unavailableColumns]].map(([name,value])=><section key={name}><small>{name}</small><strong>{value}</strong></section>)}</div>
 <p>Eligible sample columns: {report.eligibleColumns}. Not successfully sampled: {report.eligibleColumns-report.sampledColumns}.</p>
 <p>Coverage is limited to column names and, if enabled, bounded samples. No raw values are displayed.</p>
 <label>Classification <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option>{[...new Set(report.findings.map(f=>f.kind))].sort().map(k=><option key={k}>{k}</option>)}</select></label>
 <div className="sd-scroll"><table><thead><tr><th>Column</th><th>Classification</th><th>Evidence</th><th>Matches / inspected</th></tr></thead><tbody>{report.findings.filter(f=>filter==='all'||f.kind===filter).map(f=><tr key={JSON.stringify([f.column,f.kind,f.evidence])}><td>{f.column}</td><td>{f.kind}</td><td>{f.evidence}</td><td>{f.evidence==='sample-pattern'?`${f.matched} / ${f.inspected}`:'—'}</td></tr>)}</tbody></table></div>
 {!report.findings.length&&<p>No findings in inspected data. Sensitive information may still be present.</p>}</>}
 </main></dialog>;
}
