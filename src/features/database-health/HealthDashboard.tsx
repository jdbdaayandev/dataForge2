import { useEffect, useRef, useState } from 'react';
import { HealthMonitor, type HealthSample } from './health-monitor';
import { queryHealthMetrics } from './health-query';
import './health-dashboard.css';

function format(value: number | null | undefined, suffix = '') { return value == null ? '—' : value.toLocaleString(undefined, {maximumFractionDigits: 1}) + suffix; }
function Trend({samples}: {samples: readonly HealthSample[]}) {
  const values = samples.map(s => s.report.questionsPerSecond);
  const max = Math.max(1, ...values.map(v => v ?? 0));
  const start = samples[0]?.snapshot.timestamp ?? 0;
  const span = Math.max(1, (samples[samples.length-1]?.snapshot.timestamp ?? start)-start);
  const point = (i: number, v: number) => `${10+580*(samples[i].snapshot.timestamp-start)/span},${130-120*v/max}`;
  return <svg viewBox="0 0 600 145" role="img" aria-label="Questions per second trend" className="hd-chart">
    <path d="M10 10 V130 H590" fill="none" stroke="var(--app-border)"/>
    {values.map((v,i) => {const prev=values[i-1]; return v != null && prev != null ? <line key={i} x1={point(i-1,prev).split(',')[0]} y1={point(i-1,prev).split(',')[1]} x2={point(i,v).split(',')[0]} y2={point(i,v).split(',')[1]} stroke="var(--app-primary)" strokeWidth="2"/> : null;})}
    {values.map((v,i)=>v==null?null:<circle key={i} cx={point(i,v).split(',')[0]} cy={point(i,v).split(',')[1]} r="2" fill="var(--app-primary)"/>)}
  </svg>;
}
export default function HealthDashboard({connectionNames,onClose}: {connectionNames: Record<string,string>; onClose:()=>void}) {
  const [connection,setConnection]=useState('');
  const [interval,setIntervalMs]=useState(10000);
  const [running,setRunning]=useState(false);
  const [samples,setSamples]=useState<readonly HealthSample[]>([]);
  const [error,setError]=useState('');
  const [waiting,setWaiting]=useState(false);
  const monitor=useRef<HealthMonitor|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal(); return ()=>{monitor.current?.stop();};},[]);
  const stop=()=>{monitor.current?.stop();setRunning(false);setWaiting(false);};
  const start=()=>{
    if (!connection || running) return;
    // Reuse the monitor for the same connection so an outstanding request cannot overlap.
    const m=monitor.current ?? new HealthMonitor(connection,queryHealthMetrics);
    monitor.current=m;
    setError('');setWaiting(true);
    try {m.start(interval,()=>{setSamples(m.history());setWaiting(false);setError('');},()=>{setWaiting(false);setError('Collection failed. Verify the connection and permissions. Monitoring will retry.');});setRunning(true);}
    catch {setWaiting(false);setError('Previous collection is still settling. Try again shortly.');}
  };
  const latest=samples[samples.length-1];
  const s=latest?.snapshot,r=latest?.report;
  return <dialog ref={dialog} className="hd-dialog" onCancel={e=>{e.preventDefault();onClose();}}>
    <header className="hd-header"><h2>Database Health</h2><button onClick={onClose} aria-label="Close dashboard">×</button></header>
    <div className="hd-body">
      <div className="hd-controls"><label>Connection<select value={connection} disabled={running || monitor.current!==null} onChange={e=>setConnection(e.target.value)}><option value="">Select a connected server</option>{Object.entries(connectionNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>Refresh<select value={interval} disabled={running} onChange={e=>setIntervalMs(Number(e.target.value))}>{[5000,10000,30000,60000].map(ms=><option key={ms} value={ms}>{ms/1000}s</option>)}</select></label>
      <button disabled={!connection || running} onClick={start}>Start</button><button disabled={!running} onClick={stop}>Stop</button></div>
      <p className="hd-muted">{running ? waiting?'Collecting first sample…':'Monitoring active' : 'Monitoring stopped'} · Read-only · Session history. Reopen to switch server.</p>
      {error && <p role="alert" className="hd-error">{error}</p>}
      <div className="hd-grid">{[['Connections',format(s?.connections)+' / '+format(s?.maxConnections)],['Connection utilization',format(r?.connectionUsagePercent,'%')],['Questions / second',format(r?.questionsPerSecond)],['Buffer hit ratio',format(r?.bufferHitPercent,'%')],['Running threads',format(s?.runningThreads)],['Uptime (seconds)',format(s?.uptime)]].map(([label,value])=><section key={label}><span>{label}</span><strong>{value}</strong></section>)}</div>
      <section className="hd-panel"><h3>Query activity</h3><Trend samples={samples}/><p className="hd-muted">{samples.length} samples · Peak: {format(samples.reduce<number|null>((m,x)=>x.report.questionsPerSecond==null?m:Math.max(m??0,x.report.questionsPerSecond),null))} questions/s · Last sample: {s?new Date(s.timestamp).toLocaleTimeString():'—'}</p></section>
      <section className="hd-panel"><h3>Health recommendations</h3>{r?.findings.length ? r.findings.map(f=><p key={f}>{f}</p>):<p className="hd-muted">{r?'No threshold warnings in latest sample. Missing metrics may limit assessment.':'Collect metrics to begin assessment.'}</p>}</section>
    </div>
  </dialog>;
}
