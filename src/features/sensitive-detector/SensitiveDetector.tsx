import { useEffect, useRef, useState } from 'react';
import { loadSensitiveScan } from './sensitive-query';
import type { ScanReport } from './sensitive-scan';
import { Button, Input, Select, Checkbox } from '../../components/ui';
import { Feedback, EmptyState } from '../../components/ui/Feedback';
import './sensitive-detector.css';

export default function SensitiveDetector({connectionNames}:{connectionNames:Record<string,string>}) {
 const active=useRef(false), pending=useRef(false);
 const [connection,setConnection]=useState(''),[schema,setSchema]=useState(''),[table,setTable]=useState('');
 const [sampling,setSampling]=useState(false),[rows,setRows]=useState(20),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [report,setReport]=useState<ScanReport|null>(null),[filter,setFilter]=useState('all');
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 function reset(){setReport(null);setError('');setFilter('all');}
 async function scan(){
  if(pending.current||!Object.prototype.hasOwnProperty.call(connectionNames,connection)||!schema.trim()||!table.trim()||(sampling&&(!Number.isInteger(rows)||rows<1||rows>100)))return;
  pending.current=true;setBusy(true);reset();
  try{const result=await loadSensitiveScan({connectionId:connection,schema,table,sampleRows:sampling?rows:0});if(active.current)setReport(result);}
  catch{if(active.current)setError('Scan could not be completed. Check connection, table and permissions.');}
  finally{pending.current=false;if(active.current)setBusy(false);}
 }
 return <section className="sd-workspace" aria-label="Sensitive Data Detector">
 <header><h2>Sensitive Data Detector</h2></header>
 <main><p>Read-only, local classification of potential sensitive data. Findings are heuristic, not proof of privacy compliance.</p>
 <form onSubmit={e=>{e.preventDefault();void scan();}}><fieldset disabled={busy}><div className="sd-controls">
 <label>Connection<Select size="compact" label="Connection" value={connection} disabled={busy} options={[{value:"",label:"Select connection"},...Object.entries(connectionNames).map(([value,label])=>({value,label}))]} onChange={value=>{setConnection(value);reset();}}/></label>
 <label>Database<Input size="compact" required maxLength={64} value={schema} onChange={e=>{setSchema(e.target.value);reset();}}/></label>
 <label>Table<Input size="compact" required maxLength={64} value={table} onChange={e=>{setTable(e.target.value);reset();}}/></label></div>
 <p><Checkbox label="Allow sample-based detection" checked={sampling} onChange={e=>{setSampling(e.target.checked);reset();}}/></p>
 {sampling&&<><p>Sample values temporarily enter application memory. Only enable for authorized data. Up to 50 eligible columns are sampled; known sensitive columns are skipped.</p><label>Rows per column <Input size="compact" type="number" min={1} max={100} required value={rows} onChange={e=>{setRows(e.target.valueAsNumber);reset();}}/></label></>}
 <p><Button variant="primary" size="compact" type="submit" loading={busy} disabled={!Object.prototype.hasOwnProperty.call(connectionNames,connection)||!schema.trim()||!table.trim()}>{busy?'Scanning…':'Run scan'}</Button></p></fieldset></form>
 {busy&&<p role="status">Scanning selected table… Closing hides results but does not cancel native requests.</p>}{error&&<Feedback tone="error">{error}</Feedback>}
 {report&&<><h3>{report.schema}.{report.table}</h3><div className="sd-metrics">{[['Columns',report.columns],['Sensitive columns',new Set(report.findings.map(f=>f.column)).size],['Sampled columns',report.sampledColumns],['Unavailable samples',report.unavailableColumns]].map(([name,value])=><section key={name}><small>{name}</small><strong>{value}</strong></section>)}</div>
 <p>Eligible sample columns: {report.eligibleColumns}. Not successfully sampled: {report.eligibleColumns-report.sampledColumns}.</p>
 <p>Coverage is limited to column names and, if enabled, bounded samples. No raw values are displayed.</p>
 <label>Classification <Select size="compact" label="Classification" value={filter} onChange={setFilter} options={[{value:"all",label:"All"},...[...new Set(report.findings.map(f=>f.kind))].sort().map(value=>({value,label:value}))]}/></label>
 <div className="sd-scroll"><table><thead><tr><th>Column</th><th>Classification</th><th>Evidence</th><th>Matches / inspected</th></tr></thead><tbody>{report.findings.filter(f=>filter==='all'||f.kind===filter).map(f=><tr key={JSON.stringify([f.column,f.kind,f.evidence])}><td>{f.column}</td><td>{f.kind}</td><td>{f.evidence}</td><td>{f.evidence==='sample-pattern'?`${f.matched} / ${f.inspected}`:'—'}</td></tr>)}</tbody></table></div>
 {!report.findings.length&&<EmptyState title="No findings" description="Sensitive information may still be present."/>}</>}
 </main></section>;
}
