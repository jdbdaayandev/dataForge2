import {useEffect,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {EmptyState} from '../../components/ui/Feedback';
import {Button,Input,Select} from '../../components/ui';
import type {ObjectTab} from '../workspace/useWorkspace';
import {filterDependencies,dependencyReportText,type DependencyReport} from './object-dependencies';
type Kind='procedure'|'function'|'trigger'|'event'|'view';
export default function ObjectDependencies({tab,kind}:{tab:ObjectTab;kind:Kind}){
 const [report,R]=useState<DependencyReport|null>(null),[error,E]=useState(''),[busy,B]=useState(true),[revision,V]=useState(0),[search,S]=useState(''),[relation,F]=useState(''),[message,M]=useState('');
 const identity=JSON.stringify([tab.connectionId,tab.database,tab.name,kind,revision]);
 const [loaded,K]=useState('');
 useEffect(()=>{let active=true;R(null);E('');B(true);S('');F('');M('');void invoke<DependencyReport>('database_object_dependencies',{input:{connectionId:tab.connectionId,database:tab.database,name:tab.name,kind}}).then(v=>{if(active){R(v);K(identity)}}).catch(e=>{if(active){E(String(e));K(identity)}}).finally(()=>{if(active)B(false)});return()=>{active=false}},[tab.connectionId,tab.database,tab.name,kind,revision,identity]);
 const current=loaded===identity&&!busy?report:null;
 const rows=current?filterDependencies(current.rows,search,relation):[];
 const all=current?filterDependencies(current.rows):[];
 return <div style={{padding:12,overflow:'auto',fontSize:11}}><div className="hx-procedure-toolbar"><Button size="compact" disabled={busy} onClick={()=>V(v=>v+1)}>Refresh dependencies</Button><Button size="compact" disabled={!current} onClick={()=>{if(current)void navigator.clipboard.writeText(dependencyReportText(current)).then(()=>M('Report copied')).catch(()=>M('Copy failed'))}}>Copy report</Button></div><p>Visible direct metadata only. Routine bodies, dynamic SQL and indirect dependencies are not resolved. An empty report does not mean deletion is safe.</p>{message&&<p role="status">{message}</p>}{(busy||loaded!==identity)&&<EmptyState loading title="Loading dependencies…"/>}{loaded===identity&&error&&<EmptyState tone="error" title="Unable to load dependencies" description={error} onRetry={()=>V(v=>v+1)}/>}{current&&<><div className="hx-procedure-toolbar"><Input size="compact" placeholder="Filter dependencies" value={search} onChange={e=>S(e.target.value)}/><Select size="compact" label="Relationship" value={relation} options={[{value:'',label:'All relationships'},...Array.from(new Set(all.map(r=>r.relation))).map(v=>({value:v,label:v}))]} onChange={F}/></div><p>{rows.length} of {all.length} visible relationships</p>{current.warnings.map((w,i)=><p key={i}>{w}</p>)}<table className="hex-backup-table"><thead><tr>{['Relationship','Database','Object','Type'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={JSON.stringify(r)}><td>{r.relation}</td><td>{r.database}</td><td>{r.name}</td><td>{r.kind}</td></tr>)}</tbody></table>{!rows.length&&<EmptyState title={all.length?'No matching relationships':'No visible relationships found'} description="Metadata visibility depends on server permissions."/>}</>}</div>
}
