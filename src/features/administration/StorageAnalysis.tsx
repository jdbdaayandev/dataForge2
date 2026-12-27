import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw } from 'lucide-react';
import { Button, Input, Select } from '../../components/ui';
import { MultiSelect } from '../../components/ui/MultiSelect';
import { EmptyState } from '../../components/ui/Feedback';
import { bytes, total, sum, format, ratio, recommendation, delta, type StorageRow } from './storage-metrics';
import './storage-analysis.css';
type Baseline = {connectionId:string;at:string;rows:StorageRow[]};
let retainedBaseline:Baseline|null=null;
export default function StorageAnalysis({connectionId}:{connectionId:string}) {
 const [rows,setRows]=useState<StorageRow[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[revision,setRevision]=useState(0),[search,setSearch]=useState(''),[scope,setScope]=useState('tables'),[filter,setFilter]=useState<string[]|null>(null);
 const [baseline,setBaseline]=useState<Baseline|null>(()=>retainedBaseline?.connectionId===connectionId?retainedBaseline:null);
 const [sample,setSample]=useState<{connectionId:string;at:string}|null>(null);
 useEffect(()=>{let active=true;setLoading(true);setError(false);void invoke<StorageRow[]>('database_storage_analysis',{connectionId}).then(v=>{if(active){setRows(v);setSample({connectionId,at:new Date().toLocaleString()});}}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[connectionId,revision]);
 const databases=Array.from(new Set(rows.map(r=>r.schema))).sort();
 const visible=rows.filter(r=>(filter===null||filter.includes(r.schema))&&`${r.schema}.${scope==='tables'?r.name:''}`.toLowerCase().includes(search.toLowerCase()));
 const data=sum(visible.map(r=>bytes(r.data))),indexes=sum(visible.map(r=>bytes(r.indexes))),size=sum([data,indexes]);
 const groups=new Map<string,StorageRow[]>();for(const r of visible){const g=groups.get(r.schema)??[];g.push(r);groups.set(r.schema,g);}
 const entries=scope==='tables'?visible.map(r=>({key:JSON.stringify([r.schema,r.name]),schema:r.schema,name:r.name,engine:r.engine,data:bytes(r.data),indexes:bytes(r.indexes),size:total(r),free:bytes(r.free)})):Array.from(groups,([schema,g])=>({key:schema,schema,name:`${g.length} tables`,engine:'—',data:sum(g.map(r=>bytes(r.data))),indexes:sum(g.map(r=>bytes(r.indexes))),size:sum(g.map(total)),free:null}));
 entries.sort((a,b)=>a.size===b.size?0:a.size===null?1:b.size===null?-1:a.size>b.size?-1:1);
 const before=baseline?.connectionId===connectionId?baseline:null;
 const previous=new Map((before?.rows??[]).map(r=>[JSON.stringify([r.schema,r.name]),r]));
 const validSample=sample?.connectionId===connectionId&&!loading&&!error;
 const refresh=()=>setRevision(v=>v+1);
 return <section className="hex-admin-users hex-storage" aria-busy={loading}><div className="hex-admin-heading"><h2>Storage analysis</h2></div><div className="hex-admin-user-toolbar"><Button size="compact" disabled={loading} onClick={refresh}><RefreshCw size={14}/>Refresh</Button><Select size="compact" label="View" value={scope} onChange={setScope} options={[{value:'tables',label:'Tables'},{value:'databases',label:'Databases'}]}/><MultiSelect size="compact" label="Filter databases" options={databases.map(d=>({value:d,label:d}))} value={filter??databases} onChange={setFilter} placeholder="Select databases" allLabel="All databases"/><Button size="compact" disabled={!validSample} onClick={()=>{const b={connectionId,at:sample!.at,rows:[...rows]};retainedBaseline=b;setBaseline(b);}}>Capture baseline</Button>{before&&<Button size="compact" onClick={()=>{retainedBaseline=null;setBaseline(null);}}>Clear baseline</Button>}<Input aria-label="Search storage" placeholder="Search…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 <div className="hex-storage-summary">{[['Databases',String(groups.size)],['Tables',String(visible.length)],['Total allocated',format(size)],['Data',format(data)],['Indexes',format(indexes)],['Index share',ratio(indexes,size)]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
 <div className="hex-storage-note">{before?`Baseline: ${before.at} · Latest: ${sample?.at??'—'} · Refresh after maintenance. Comparison matches table names; renamed or new tables have no baseline. `:'Capture a baseline before maintenance, then refresh afterward. ' }Estimated metadata · Free space may be shared across tablespaces and is not guaranteed reclaimable. {error&&rows.length>0?'Refresh failed; showing previous snapshot.':''}</div>
 {entries.length?<div className="hex-storage-grid"><table><thead><tr><th>Database</th><th>{scope==='tables'?'Table':'Tables'}</th><th>Engine</th><th>Data</th><th>Indexes</th><th>Total ↓</th><th>Index share</th><th>Reported free</th>{scope==='tables'&&<><th>Recommendation</th>{before&&<th>Allocated change</th>}</>}</tr></thead><tbody>{entries.map(r=><tr key={r.key}><td title={r.schema}>{r.schema}</td><td title={r.name}>{r.name}</td><td>{r.engine}</td><td>{format(r.data)}</td><td>{format(r.indexes)}</td><td>{format(r.size)}</td><td>{ratio(r.indexes,r.size)}</td><td>{format(r.free)}</td>{scope==='tables'&&<><td>{recommendation({schema:r.schema,name:r.name,engine:r.engine,data:r.data?.toString()??null,indexes:r.indexes?.toString()??null,free:r.free?.toString()??null,rows:null})}</td>{before&&<td>{delta(r.size,previous.has(r.key)?total(previous.get(r.key)!):null)}</td>}</>}</tr>)}</tbody></table></div>:<div className="hex-storage-empty">{loading?<EmptyState loading title="Inspecting storage…"/>:error?<EmptyState tone="error" title="Unable to inspect storage" onRetry={refresh}/>:<EmptyState title="No matching tables"/>}</div>}
 <footer className="hex-admin-footer">{entries.length} results · Largest first · Read-only{loading?' · Refreshing…':''}</footer></section>;
}
