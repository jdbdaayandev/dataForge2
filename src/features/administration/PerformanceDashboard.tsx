import {useEffect,useRef,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {RefreshCw} from 'lucide-react';
import {Button,Select} from '../../components/ui';
import {EmptyState} from '../../components/ui/Feedback';
import {sample,rate,ratio,advancedMetrics,type Sample,type CounterRow} from './performance-metrics';
import './performance-dashboard.css';
import SlowQueries from './SlowQueries';
type Point={at:number; qps:number|null; received:number|null; sent:number|null; threads:number|null} & ReturnType<typeof advancedMetrics>;
function format(value:number|null|undefined,suffix=''){return value==null?'—':`${value.toLocaleString(undefined,{maximumFractionDigits:2})}${suffix}`;}
function Trend({label,points,field,unit}:{label:string;points:Point[];field:Exclude<keyof Point,'at'>;unit:string}){
 const values=points.map(p=>p[field]); const max=Math.max(1,...values.map(v=>v??0));
 const first=points[0]?.at??0,last=points[points.length-1]?.at??first;
 const x=(i:number)=>8+284*(points[i].at-first)/Math.max(1,last-first);
 const y=(v:number)=>84-76*v/max;
 return <div className="hex-perf-chart"><small>{label}</small><strong>{format(values[values.length-1],unit)}</strong><svg viewBox="0 0 300 92" role="img" aria-label={`${label}, recent samples`}><path d="M8 8V84H292" fill="none" stroke="var(--app-border)"/>{values.map((v,i)=>v===null?null:<g key={i}>{i>0&&values[i-1]!==null&&<line x1={x(i-1)} y1={y(values[i-1]!)} x2={x(i)} y2={y(v)} stroke="currentColor" strokeWidth="2"/>}<circle cx={x(i)} cy={y(v)} r="2" fill="currentColor"/></g>)}</svg><small>Scale: 0 – {format(max,unit)}</small></div>;
}
export default function PerformanceDashboard({connectionId,onOpenQuery}:{connectionId:string;onOpenQuery:(connectionId:string,database:string|null,sql?:string)=>void}){
 const [view,setView]=useState<'overview'|'slow'>('overview');
 const [interval,setIntervalValue]=useState('5');const [revision,setRevision]=useState(0);
 const [points,setPoints]=useState<Point[]>([]);const [latest,setLatest]=useState<Sample>();const [capacity,setCapacity]=useState<number>();
 const [busy,setBusy]=useState(false);const [error,setError]=useState(false);
 const previous=useRef<Sample|undefined>(undefined);const inFlight=useRef(false);
 useEffect(()=>{
  if(view!=='overview')return;
  let active=true;let timer:ReturnType<typeof setTimeout>;
  const schedule=()=>{if(active&&interval!=='0')timer=setTimeout(run,Number(interval)*1000);};
  async function run(){
   if(!active)return;
   if(inFlight.current){timer=setTimeout(run,200);return;}
   inFlight.current=true;setBusy(true);
   try{
    const rows=await invoke<CounterRow[]>('database_server_status',{connectionId,scope:'global'});
    const current=sample(rows,performance.now());
    if(!active)return;
    const prior=previous.current;previous.current=current;
    setLatest(current);setPoints(p=>[...p,{at:current.at,...advancedMetrics(prior,current),qps:rate(prior,current,'queries'),received:rate(prior,current,'bytes_received'),sent:rate(prior,current,'bytes_sent'),threads:current.values.get('threads_connected')??null}].slice(-60));setError(false);
    try{const vars=await invoke<CounterRow[]>('database_server_variables',{connectionId,scope:'global'});if(active)setCapacity(sample(vars,0).values.get('max_connections'));}catch{if(active)setCapacity(undefined);}
   }catch{if(active){setError(true);previous.current=undefined;setPoints(p=>[...p,{at:performance.now(),...advancedMetrics(undefined,{at:0,values:new Map()}),qps:null,received:null,sent:null,threads:null}].slice(-60));}}
   finally{inFlight.current=false;if(active){setBusy(false);schedule();}}
  }
  void run();return()=>{active=false;clearTimeout(timer);};
 },[connectionId,interval,revision,view]);
 const recent=points[points.length-1];
 const v=latest?.values;const connected=v?.get('threads_connected');
 return <section className="hex-admin-users hex-performance"><div className="hex-admin-user-toolbar" aria-label="Performance views"><Button size="compact" variant={view==='overview'?'primary':'ghost'} aria-pressed={view==='overview'} onClick={()=>setView('overview')}>Overview</Button><Button size="compact" variant={view==='slow'?'primary':'ghost'} aria-pressed={view==='slow'} onClick={()=>setView('slow')}>Slow Queries</Button></div>{view==='slow'?<SlowQueries connectionId={connectionId} onOpenQuery={onOpenQuery}/>:<><div className="hex-admin-heading"><h2>Server performance</h2></div><div className="hex-admin-user-toolbar"><Button size="compact" disabled={busy} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={14}/>Refresh</Button><Select size="compact" label="Refresh interval" value={interval} onChange={setIntervalValue} options={[{value:'0',label:'Manual'},{value:'5',label:'Every 5 seconds'},{value:'10',label:'Every 10 seconds'},{value:'30',label:'Every 30 seconds'}]}/></div>
 {error&&<div role="alert" className="hex-perf-note">Refresh failed. Previous statistics may be stale.</div>}
 {!latest?<EmptyState loading={busy} title={error?'Unable to read performance statistics':'Collecting server statistics…'} onRetry={()=>setRevision(n=>n+1)}/>:<div className="hex-perf-body"><div className="hex-perf-grid">{[['Connected threads',format(connected)],['Running threads',format(v?.get('threads_running'))],['Connection utilization',format(ratio(connected,capacity),'%')],['Buffer pool occupancy',format(ratio(v?.get('innodb_buffer_pool_pages_data'),v?.get('innodb_buffer_pool_pages_total')),'%')]].map(([label,value])=><div className="hex-perf-chart" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="hex-perf-grid">{([{label:'Queries per second',field:'qps',unit:'/s'},{label:'Network received',field:'received',unit:' B/s'},{label:'Network sent',field:'sent',unit:' B/s'},{label:'Connected threads',field:'threads',unit:''}] as const).map(props=><Trend key={props.field} points={points} {...props}/>)}</div><h3 className="hex-perf-subheading">Efficiency indicators</h3><div className="hex-perf-grid">{[['Buffer pool hit ratio',format(recent?.bufferHit,'%')],['Thread cache efficiency (estimate)',format(recent?.threadHit,'%')],['Disk temporary table ratio',format(recent?.diskTemp,'%')],['Aborted clients',format(recent?.abortedClients,'/s')]].map(([label,value])=><div className="hex-perf-chart" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><h3 className="hex-perf-subheading">Contention and connection failures</h3><div className="hex-perf-grid">{([{label:'Slow queries',field:'slow',unit:'/s'},{label:'Table lock waits',field:'locks',unit:'/s'},{label:'Aborted connections',field:'aborted',unit:'/s'}] as const).map(props=><Trend key={props.field} points={points} {...props}/>)}</div><div className="hex-perf-note">Efficiency ratios use changes between samples, not lifetime totals. No activity, unsupported counters or inconsistent samples show a dash. Thread cache efficiency is estimated from threads created versus connection attempts.</div><div className="hex-perf-note">Rates require two successful samples. Missing or reset counters are shown as gaps. Includes monitoring traffic.</div></div>}
 <footer className="hex-admin-footer">{busy?'Refreshing…':error?'Refresh failed':interval==='0'?'Manual refresh':'Live monitoring'} · Last 60 samples · Read-only</footer></>}</section>;
}
