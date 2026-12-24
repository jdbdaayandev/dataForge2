import { Button } from '../../components/ui';
import { useEffect, useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import DdlEditor from './DdlEditor';
import type { ObjectTab } from '../workspace/useWorkspace';
import { executeQuery, type QueryResult } from '../query/query.service';
import { quoteTableIdentifier as q } from './table-data.service';
import TableDataWorkspace from './TableDataWorkspace';
import './table-data.css';
const tabs = ['Data','Structure','Indexes','Foreign Keys','Triggers','DDL','Info'] as const;
type Pane = typeof tabs[number];
export default function TableWorkspaceTabs({tab,connected}:{tab:ObjectTab;connected:boolean}) {
 const [pane,setPane]=useState<Pane>('Data');
 const [result,setResult]=useState<QueryResult|null>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  let active=true; setResult(null);setError('');setBusy(false);
  if(pane==='Data'||!connected)return;
  setBusy(true);
  async function load(){
   const table=`${q(tab.database)}.${q(tab.name)}`;
   // Hex literals avoid SQL-mode-dependent string escaping.
   const literal=(s:string)=>`CONVERT(0x${Array.from(new TextEncoder().encode(s),b=>b.toString(16).padStart(2,'0')).join('')} USING utf8mb4)`;
   const where=`TABLE_SCHEMA = ${literal(tab.database)} AND TABLE_NAME = ${literal(tab.name)}`;
   const sql= pane==='Structure'?`SHOW FULL COLUMNS FROM ${table}`:pane==='Indexes'?`SHOW INDEX FROM ${table}`:pane==='DDL'?`SHOW CREATE TABLE ${table}`:pane==='Foreign Keys'?`SELECT CONSTRAINT_NAME,COLUMN_NAME,REFERENCED_TABLE_SCHEMA,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE ${where} AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY CONSTRAINT_NAME,ORDINAL_POSITION`:pane==='Triggers'?`SELECT TRIGGER_NAME,ACTION_TIMING,EVENT_MANIPULATION,ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA = ${literal(tab.database)} AND EVENT_OBJECT_TABLE = ${literal(tab.name)}`:`SELECT ENGINE,TABLE_COLLATION,TABLE_ROWS,DATA_LENGTH,INDEX_LENGTH,AUTO_INCREMENT,CREATE_TIME FROM information_schema.TABLES WHERE ${where}`;
   return executeQuery({connectionId:tab.connectionId,database:tab.database,sql,timeoutSeconds:60});
  }
  void load().then(r=>{if(active)setResult(r);}).catch(e=>{if(active)setError(String(e));}).finally(()=>{if(active)setBusy(false);});
  return ()=>{active=false;};
 },[pane,connected,tab.connectionId,tab.database,tab.name,revision]);
 const [notice,setNotice]=useState('');
 useEffect(()=>setNotice(''),[pane,revision,connected]);
 const ddlCell=result?.rows[0]?.[1];
 const ddl=pane==='DDL' && ddlCell?.kind==='text' ? ddlCell.value : '';
 async function copyDdl(){try{await navigator.clipboard.writeText(ddl);setNotice('Copied SQL');}catch{setNotice('Unable to copy SQL');}}
 const display=(c:QueryResult['rows'][number][number])=>c.kind==='null'?'NULL':c.value;
 return <div className="df-table-tabs-workspace"><div className="df-table-tabs" role="tablist" aria-label="Table workspace">{tabs.map(t=><button key={t} role="tab" aria-selected={pane===t} onClick={()=>setPane(t)}>{t}</button>)}</div>
 <div className="df-table-tab-content" hidden={pane!=='Data'}><TableDataWorkspace tab={tab} connected={connected}/></div>
 {pane!=='Data'&&<div className="df-table-tab-content"><div className="df-table-data-toolbar"><Button size="compact" variant="outline" disabled={!connected||busy} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={13}/>Refresh</Button>{pane==='DDL'&&<><Button size="compact" variant="outline" disabled={!ddl||busy||!connected} onClick={()=>void copyDdl()}><Copy size={13}/>Copy SQL</Button><span role="status">{notice}</span></>}<span className="df-table-data-mode">Read-only · {pane==='Info'?'Row count may be estimated':'Structure editing in Phase 8'}</span></div><div className={pane==='DDL'&&ddl&&!busy&&!error&&connected?'df-ddl-pane':'df-table-tab-scroll'}>{!connected?<p>Connection unavailable.</p>:busy?<p>Loading…</p>:error?<p role="alert">{error}</p>:result?<>{result.truncated&&<p>Results truncated.</p>}{pane==='DDL'?(ddl?<DdlEditor tabId={tab.id} value={ddl}/>:<p>No definition returned.</p>):result.rows.length?<table><thead><tr>{result.columns.map((c,i)=><th key={i}>{c.name}</th>)}</tr></thead><tbody>{result.rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{display(c)}</td>)}</tr>)}</tbody></table>:<p>No records returned.</p>}</>:null}</div></div>}</div>;
}
