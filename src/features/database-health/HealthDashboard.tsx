import { useEffect, useRef, useState } from 'react';
import { HealthMonitor, type HealthSample } from './health-monitor';
import { queryHealthMetrics } from './health-query';
import { Button, Select } from '../../components/ui';
import { Feedback } from '../../components/ui/Feedback';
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
export default function HealthDashboard({connectionNames}: {connectionNames: Record<string,string>}) {
  const [connection,setConnection]=useState('');
  const [interval,setIntervalMs]=useState(10000);
  const [running,setRunning]=useState(false);
  const [samples,setSamples]=useState<readonly HealthSample[]>([]);
  const [error,setError]=useState('');
  const [waiting,setWaiting]=useState(false);
  const monitor=useRef<HealthMonitor|null>(null);
  useEffect(()=>()=>{monitor.current?.stop();},[]);
  const stop=()=>{monitor.current?.stop();setRunning(false);setWaiting(false);};
  const start=()=>{
    if (!Object.prototype.hasOwnProperty.call(connectionNames,connection) || running) return;
    // Reuse the monitor for the same connection so an outstanding request cannot overlap.
    const m=monitor.current ?? new HealthMonitor(connection,queryHealthMetrics);
    monitor.current=m;
    setError('');setWaiting(true);
    try {m.start(interval,()=>{setSamples(m.history());setWaiting(false);setError('');},()=>{setWaiting(false);setError('Collection failed. Verify the connection and permissions. Monitoring will retry.');});setRunning(true);}
    catch {setWaiting(false);setError('Previous collection is still settling. Try again shortly.');}
  };
  useEffect(()=>{if(connection && !Object.prototype.hasOwnProperty.call(connectionNames,connection)){monitor.current?.stop();monitor.current=null;setRunning(false);setWaiting(false);setConnection('');setSamples([]);setError('Connection disconnected. Select a connected server.');}},[connection,connectionNames]);
  const latest=samples[samples.length-1];
  const s=latest?.snapshot,r=latest?.report;
  return <section className="hd-workspace" aria-label="Database Health">
    <header className="hd-header"><h2>Database Health</h2></header>
    <div className="hd-body">
      <div className="hd-controls"><label>Connection<Select size="compact" label="Connection" value={connection} disabled={running || monitor.current!==null} onChange={setConnection} options={[{value:'',label:'Select a connected server'},...Object.entries(connectionNames).map(([value,label])=>({value,label}))]}/></label>
      <label>Refresh<Select size="compact" label="Refresh interval" value={String(interval)} disabled={running} onChange={value=>setIntervalMs(Number(value))} options={[5000,10000,30000,60000].map(ms=>({value:String(ms),label:`${ms/1000}s`}))}/></label>
      <Button size="compact" variant="primary" disabled={!connection || running} onClick={start}>Start</Button><Button size="compact" disabled={!running} onClick={stop}>Stop</Button></div>
      <p className="hd-muted">{running ? waiting?'Collecting first sample…':'Monitoring active' : 'Monitoring stopped'} · Read-only · Session history. Reopen to switch server.</p>
      {error && <Feedback tone="error">{error}</Feedback>}
      <div className="hd-grid">{[['Connections',format(s?.connections)+' / '+format(s?.maxConnections)],['Connection utilization',format(r?.connectionUsagePercent,'%')],['Questions / second',format(r?.questionsPerSecond)],['Buffer hit ratio',format(r?.bufferHitPercent,'%')],['Running threads',format(s?.runningThreads)],['Uptime (seconds)',format(s?.uptime)]].map(([label,value])=><section key={label}><span>{label}</span><strong>{value}</strong></section>)}</div>
      <section className="hd-panel"><h3>Query activity</h3><Trend samples={samples}/><p className="hd-muted">{samples.length} samples · Peak: {format(samples.reduce<number|null>((m,x)=>x.report.questionsPerSecond==null?m:Math.max(m??0,x.report.questionsPerSecond),null))} questions/s · Last sample: {s?new Date(s.timestamp).toLocaleTimeString():'—'}</p></section>
      <section className="hd-panel"><h3>Server metrics — latest sample</h3><div className="hd-table-scroll"><table className="hd-metrics"><thead><tr><th>Metric</th><th>Current value</th><th>Interpretation</th></tr></thead><tbody>{[
        ['Connected sessions',format(s?.connections),'Open client connections'],
        ['Connection capacity',format(s?.maxConnections),'Configured maximum connections'],
        ['Available connections',s?.connections!=null&&s.maxConnections!=null?format(Math.max(0,s.maxConnections-s.connections)):'—','Remaining configured capacity'],
        ['Connection utilization',format(r?.connectionUsagePercent,'%'),'75% or more warrants attention; 90% or more is high'],
        ['Running threads',format(s?.runningThreads),'Threads currently executing work'],
        ['Questions / second',format(r?.questionsPerSecond),'Average SQL questions per second since previous sample'],
        ['Total questions',format(s?.questions),'Server counter since startup'],
        ['Aborted connections / second',format(r?.abortedConnectsPerSecond),'Failed connection attempts per second'],
        ['Total aborted connections',format(s?.abortedConnects),'Server counter since startup'],
        ['Buffer hit ratio',format(r?.bufferHitPercent,'%'),'Interval cache hit ratio; below 95% merits review'],
        ['Buffer read requests',format(s?.bufferRequests),'Cumulative logical InnoDB reads'],
        ['Buffer disk reads',format(s?.bufferReads),'Cumulative physical InnoDB reads'],
        ['Uptime',s?.uptime==null?'—':`${Math.floor(s.uptime/86400)}d ${Math.floor(s.uptime%86400/3600)}h ${Math.floor(s.uptime%3600/60)}m`,'Time since server startup'],
      ].map(([label,value,description])=><tr key={label}><th scope="row">{label}</th><td>{value}</td><td>{description}</td></tr>)}</tbody></table></div><p className="hd-muted">A dash means unavailable or insufficient samples, not zero. Rates require two valid samples.</p></section>
      <section className="hd-panel"><h3>Health recommendations</h3>{r?.findings.length ? r.findings.map(f=><p key={f}>{f}</p>):<p className="hd-muted">{r?'No threshold warnings in latest sample. Missing metrics may limit assessment.':'Collect metrics to begin assessment.'}</p>}</section>
    </div>
  </section>;
}
