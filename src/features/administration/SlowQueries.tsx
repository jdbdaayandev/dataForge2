import {useEffect,useRef,useState} from 'react';
import {Button,Input,Select} from '../../components/ui';
import {Feedback,EmptyState} from '../../components/ui/Feedback';
import {RefreshCw,Copy,FileCode} from 'lucide-react';
import {executeQuery} from '../query/query.service';
import './slow-queries.css';

type Row={started:string;account:string;duration:number;lock:string;sent:string;examined:string;database:string;sql:string;partial:boolean};
const readText=(cell:Awaited<ReturnType<typeof executeQuery>>['rows'][number][number])=>cell?.kind==='text'?cell.value:'';
const limits=[{value:'50',label:'Latest 50'},{value:'100',label:'Latest 100'},{value:'250',label:'Latest 250'}];
export default function SlowQueries({connectionId,onOpenQuery}:{connectionId:string;onOpenQuery:(connectionId:string,database:string|null,sql?:string)=>void}){
 const [limit,setLimit]=useState('100');const [search,setSearch]=useState('');const [sort,setSort]=useState('recent');
 const [rows,setRows]=useState<Row[]>([]);const [selected,setSelected]=useState<number|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [config,setConfig]=useState('');const [notice,setNotice]=useState('');const [loaded,setLoaded]=useState(false);
 const generation=useRef(0);const running=useRef(false);
 useEffect(()=>()=>{generation.current++;running.current=false;},[]);
 async function refresh(){
  if(running.current)return;running.current=true;const token=++generation.current;setBusy(true);setError('');setNotice('');setSelected(null);setRows([]);setLoaded(false);setConfig('');
  const read=(sql:string,resultLimit:number)=>executeQuery({connectionId,database:null,sql,resultLimit,timeoutSeconds:15});
  try{
   const settings=await read("SHOW GLOBAL VARIABLES WHERE Variable_name IN ('slow_query_log','long_query_time','log_output')",10);
   const vars=new Map(settings.rows.map(r=>[readText(r[0]).toLowerCase(),readText(r[1])]));
   if(token!==generation.current)return;
   setConfig(`Logging: ${vars.get('slow_query_log')??'Unknown'} · Threshold: ${vars.get('long_query_time')??'Unknown'} s · Output: ${vars.get('log_output')??'Unknown'}`);
   const n=Number(limit);if(![50,100,250].includes(n))throw new Error('Invalid limit');
   const result=await read(`SELECT CAST(start_time AS CHAR), LEFT(CONVERT(user_host USING utf8mb4),512), CAST(TIME_TO_SEC(query_time) AS CHAR), CAST(TIME_TO_SEC(lock_time) AS CHAR), CAST(rows_sent AS CHAR), CAST(rows_examined AS CHAR), CAST(db AS CHAR), LEFT(CONVERT(sql_text USING utf8mb4),16384), IF(CHAR_LENGTH(CONVERT(sql_text USING utf8mb4))>16384,'1','0') FROM mysql.slow_log ORDER BY start_time DESC LIMIT ${n}`,n);
   if(result.truncated)throw new Error('Incomplete result');
   const next=result.rows.map(r=>{if(r.length!==9||r.some(c=>c.kind!=='text'&&c.kind!=='null'))throw new Error('Unexpected result');const duration=Number(readText(r[2]));if(!readText(r[2])||!Number.isFinite(duration)||duration<0)throw new Error('Invalid duration');return {started:readText(r[0]),account:readText(r[1]),duration,lock:readText(r[3]),sent:readText(r[4]),examined:readText(r[5]),database:readText(r[6]),sql:readText(r[7]),partial:readText(r[8])!=='0'};});
   if(token===generation.current){setRows(next);setLoaded(true);}
  }catch{if(token===generation.current)setError('Unable to read the slow query log. Check the connection, SELECT permission on mysql.slow_log, and whether this server supports table logging.');}
  finally{if(token===generation.current){running.current=false;setBusy(false);}}
 }
 const needle=search.trim().toLowerCase();const visible=rows.map((row,index)=>({row,index})).filter(({row})=>[row.sql,row.database,row.account].some(v=>v.toLowerCase().includes(needle)));if(sort==='duration')visible.sort((a,b)=>b.row.duration-a.row.duration);
 const detail=selected===null?undefined:rows[selected];const avg=rows.length?rows.reduce((sum,r)=>sum+r.duration,0)/rows.length:0;
 const seconds=(n:number)=>`${n.toLocaleString(undefined,{maximumFractionDigits:6})} s`;
 async function copy(){if(!detail)return;try{await navigator.clipboard.writeText(detail.sql);setNotice('SQL copied.');}catch{setNotice('Clipboard unavailable. Select and copy the SQL manually.');}}
 return <div className="hex-slow" aria-busy={busy}>
 <div className="hex-admin-user-toolbar"><Button size="compact" loading={busy} onClick={()=>void refresh()}><RefreshCw size={14}/>Load / Refresh</Button><Select size="compact" label="Log limit" value={limit} options={limits} disabled={busy} onChange={setLimit}/><Select size="compact" label="Sort" value={sort} options={[{value:'recent',label:'Most recent'},{value:'duration',label:'Longest first'}]} onChange={setSort}/><Input size="compact" aria-label="Search slow queries" placeholder="Search SQL, database, account" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 <div className="hex-slow-note">Reads mysql.slow_log only. FILE-only logging is not accessible here. Historical entries may remain after logging is disabled. SQL can contain sensitive values. Loading may be expensive on large log tables.</div>
 {config&&<div className="hex-slow-note">{config}</div>}{error&&<Feedback tone="error">{error}</Feedback>}
 {loaded&&<div className="hex-perf-grid hex-slow-summary">{[['Loaded entries',String(rows.length)],['Average duration',seconds(avg)],['Longest duration',seconds(Math.max(0,...rows.map(r=>r.duration)))]].map(([label,value])=><div key={label} className="hex-perf-chart"><small>{label}</small><strong>{value}</strong></div>)}</div>}
 {visible.length?<div className="hex-slow-table"><table><thead><tr>{['Started','Database','Account','Duration','Lock (s)','Rows sent','Rows examined','SQL statement'].map(v=><th key={v} scope="col">{v}</th>)}</tr></thead><tbody>{visible.map(({row,index})=><tr key={index} data-selected={selected===index}><td>{row.started}</td><td>{row.database||'—'}</td><td>{row.account}</td><td>{seconds(row.duration)}</td><td>{row.lock}</td><td>{row.sent}</td><td>{row.examined}</td><td><Button variant="ghost" size="compact" aria-pressed={selected===index} onClick={()=>{setSelected(index);setNotice('');}}><span className="hex-slow-preview">{row.sql||'(empty SQL)'}{row.partial?' …':''}</span></Button></td></tr>)}</tbody></table></div>:<EmptyState loading={busy} title={busy?'Reading slow query log…':error?'Log unavailable':loaded?(rows.length?'No matching entries':'No table log entries'):'Load slow query history'} description={loaded&&!rows.length?'Check whether TABLE logging is enabled.':undefined}/>}
 {detail&&<div className="hex-slow-detail"><div className="hex-admin-user-toolbar"><strong>Selected SQL</strong><Button size="compact" onClick={()=>void copy()}><Copy size={14}/>Copy SQL</Button><Button size="compact" disabled={detail.partial||!detail.sql} onClick={()=>onOpenQuery(connectionId,detail.database||null,detail.sql)}><FileCode size={14}/>Open in Editor</Button><Button size="compact" variant="ghost" onClick={()=>setSelected(null)}>Close</Button></div>{detail.partial&&<Feedback tone="warning">Preview limited to 16,384 characters. Opening incomplete SQL is disabled.</Feedback>}<pre>{detail.sql}</pre>{notice&&<Feedback>{notice}</Feedback>}</div>}
 <footer className="hex-admin-footer">{visible.length} of {rows.length} loaded entries · Read-only · Manual refresh</footer></div>;
}
