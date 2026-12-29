import {Button, Select, SearchableSelect} from "../../components/ui";
import {WorkspacePanel} from "../../components/ui/WorkspacePanel";
import {Feedback} from "../../components/ui/Feedback";
import { useEffect, useRef, useState } from 'react';
import { loadSecurityMetadata } from './security-query';
import { auditSecurity, type AuditReport } from './security-engine';
import type { SecurityCollection } from './security-metadata';
import './security-auditor.css';

export default function SecurityAuditor({connectionNames,onClose}:{connectionNames:Record<string,string>;onClose:()=>void}) {
 const active=useRef(false), pending=useRef(false);
 const [connection,setConnection]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
 const [result,setResult]=useState<{collection:SecurityCollection;report:AuditReport}|null>(null);
 const [filter,setFilter]=useState('all');
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 async function scan(){if(pending.current||!connection||!Object.prototype.hasOwnProperty.call(connectionNames,connection))return;pending.current=true;setBusy(true);setResult(null);setError('');try{const collection=await loadSecurityMetadata(connection);const report=auditSecurity(collection.snapshot);if(active.current)setResult({collection,report});}catch{if(active.current)setError('Unable to complete audit. Check connection and permissions.');}finally{pending.current=false;if(active.current)setBusy(false);}}
 const status=(v:boolean|undefined)=>v===undefined?'Unknown':v?'Yes':'No';
 return <WorkspacePanel title="Database Security Auditor" footer={<Button onClick={onClose}>Close</Button>}>
 <main className="sa-workspace"><p>Read-only audit of selected server settings and static global privileges. Results are incomplete and require review.</p>
 <form className="sa-controls" onSubmit={e=>{e.preventDefault();void scan();}}><label>Connection<SearchableSelect label="Connection" disabled={busy} value={connection} onChange={v=>{setConnection(v);setResult(null);setError('');}} options={[{value:"",label:"Select connection"},...Object.entries(connectionNames).map(([value,label])=>({value,label}))]}/></label><Button type="submit" variant="primary" disabled={busy||!connection}>{busy?'Collecting…':'Run audit'}</Button></form>
 {error&&<Feedback tone="error">{error}</Feedback>}{busy&&<p role="status">Collecting security metadata…</p>}
 {result&&<><div className="sa-summary">{result.report.findings.filter(f=>f.severity==='warning').length} warnings · {result.report.findings.filter(f=>f.severity==='review').length} review · {result.report.unknown.length} unknown</div>
 <section><h3>Coverage limitations</h3>{result.collection.notices.map(n=><p key={n}>{n}</p>)}</section>
 <section><h3>Findings</h3><label>Severity <Select size="compact" label="Severity" value={filter} onChange={setFilter} options={[{value:"all",label:"All"},{value:"warning",label:"Warning"},{value:"review",label:"Review"}]}/></label>{result.report.findings.filter(f=>filter==='all'||f.severity===filter).map((f,i)=><article key={i}><strong>{f.severity} · {f.rule}</strong><p>{f.subject}</p><p>{f.recommendation}</p></article>)}{!result.report.findings.some(f=>filter==='all'||f.severity===filter)&&<p>No matching findings. This does not establish security.</p>}</section>
 <section><h3>Server settings</h3><div className="sa-scroll"><table><thead><tr><th>Setting</th><th>Value</th></tr></thead><tbody>{['local_infile','require_secure_transport','skip_grant_tables','general_log'].map(k=><tr key={k}><td>{k}</td><td>{result.collection.snapshot.variables[k]??'Unknown'}</td></tr>)}</tbody></table></div></section>
 <section><h3>Account inventory</h3>{!result.collection.snapshot.accounts?<p>Unavailable</p>:<div className="sa-scroll"><table><thead><tr><th>User</th><th>Host</th><th>Locked</th><th>TLS required</th><th>Grant option</th><th>Selected elevated privileges</th></tr></thead><tbody>{result.collection.snapshot.accounts.map(a=><tr key={JSON.stringify([a.user,a.host])}><td>{a.user||'(anonymous)'}</td><td>{a.host}</td><td>{status(a.locked)}</td><td>{status(a.tlsRequired)}</td><td>{status(a.grantOption)}</td><td>{a.globalPrivileges?.join(', ')|| (a.globalPrivileges?'None detected':'Unknown')}</td></tr>)}</tbody></table></div>}</section>
 <section><h3>Unknown checks ({result.report.unknown.length})</h3><details><summary>Show unknown checks</summary><div className="sa-scroll">{result.report.unknown.map((u,i)=><p key={i}>{u}</p>)}</div></details></section></>}
 </main></WorkspacePanel>;
}
