import {useEffect,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {EmptyState} from '../../components/ui/Feedback';
import {Button} from '../../components/ui';
import type {ObjectTab} from '../workspace/useWorkspace';
type Kind='procedure'|'function'|'trigger'|'event'|'view';
type Report={rows:{database:string;name:string;kind:string;relation:string}[];warnings:string[]};
export default function ObjectDependencies({tab,kind}:{tab:ObjectTab;kind:Kind}){
 const [report,R]=useState<Report|null>(null),[error,E]=useState(''),[busy,B]=useState(true),[revision,V]=useState(0);
 useEffect(()=>{let active=true;R(null);E('');B(true);void invoke<Report>('database_object_dependencies',{input:{connectionId:tab.connectionId,database:tab.database,name:tab.name,kind}}).then(v=>{if(active)R(v)}).catch(e=>{if(active)E(String(e))}).finally(()=>{if(active)B(false)});return()=>{active=false}},[tab.connectionId,tab.database,tab.name,kind,revision]);
 return <div style={{padding:12,overflow:'auto',fontSize:11}}><Button size="compact" disabled={busy} onClick={()=>V(v=>v+1)}>Refresh dependencies</Button><p>Verified metadata only. Inspect SQL definitions separately before changing or dropping objects.</p>{busy&&<EmptyState loading title="Loading dependencies…"/>}{error&&<EmptyState tone="error" title="Unable to load dependencies" description={error} onRetry={()=>V(v=>v+1)}/>}{report&&<><table className="hex-backup-table"><thead><tr>{['Relationship','Database','Object','Type'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{report.rows.map((r,i)=><tr key={i}><td>{r.relation}</td><td>{r.database}</td><td>{r.name}</td><td>{r.kind}</td></tr>)}</tbody></table>{!report.rows.length&&<EmptyState title="No visible relationships found" description="Metadata visibility depends on server permissions."/>}{report.warnings.map((w,i)=><p key={i}>{w}</p>)}</>}</div>
}
