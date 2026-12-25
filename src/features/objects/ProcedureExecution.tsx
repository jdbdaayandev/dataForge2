import { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Button, Checkbox, Input } from '../../components/ui';
import type { ObjectTab } from '../workspace/useWorkspace';
import type { ObjectDefinition } from './object.service';
type Parameter = {name:string;mode:string;dataType:string};
type Result = {sets:{columns:string[];rows:(string|null)[][]}[];truncated:boolean};
export default function ProcedureExecution({tab,definition}:{tab:ObjectTab;definition:ObjectDefinition}) {
 const [params,P]=useState<Parameter[]|null>(null), [values,V]=useState<(string|null)[]>([]), [busy,B]=useState(false), [confirmed,C]=useState(false), [error,E]=useState(''), [result,R]=useState<Result|null>(null);
 const lock=useRef(false);
 const target={connectionId:tab.connectionId,database:tab.database,name:tab.name};
 async function load(){if(lock.current)return;lock.current=true;B(true);E('');R(null);C(false);P(null);try{const p=await invoke<Parameter[]>('database_procedure_parameters',{input:{...target,kind:'procedure'}});P(p);V(p.map(()=>''));}catch(e){E(String(e));}finally{lock.current=false;B(false);}}
 async function run(){if(lock.current||!confirmed||!params||params.some(p=>p.mode!=='IN'))return;lock.current=true;B(true);C(false);R(null);E('');try{R(await invoke<Result>('database_procedure_call',{input:{...target,expectedDdl:definition.ddl,values}}));}catch(e){E(String(e));}finally{lock.current=false;B(false);}}
 function change(i:number,v:string|null){V(old=>old.map((x,j)=>i===j?v:x));C(false);}
 return <section className="hx-procedure-form"><div><Button size="compact" disabled={busy} onClick={()=>void load()}>Load Parameters</Button></div>{params&&<><strong>CALL {tab.database}.{tab.name} ({params.length} parameters)</strong>{params.length===0&&<p>No parameters required.</p>}{params.map((p,i)=><label key={i}>{p.name} · {p.mode} · {p.dataType}<Input size="compact" value={values[i]??''} disabled={busy||values[i]===null||p.mode!=='IN'} onChange={e=>change(i,e.target.value)}/><Checkbox size="compact" checked={values[i]===null} disabled={busy||p.mode!=='IN'} onChange={e=>change(i,e.target.checked?null:'')}/>NULL</label>)}{params.some(p=>p.mode!=='IN')&&<p>OUT and INOUT parameters are not supported yet.</p>}<p>Procedures may modify data or commit transactions. Execution cannot be automatically undone.</p><label><Checkbox size="compact" checked={confirmed} disabled={busy} onChange={e=>C(e.target.checked)}/>Confirm execution</label><div><Button size="compact" disabled={busy||!confirmed||params.some(p=>p.mode!=='IN')} onClick={()=>void run()}>{busy?'Executing…':'Execute Procedure'}</Button></div></>}{error&&<p role="alert">{error}</p>}{result&&<><strong>Execution completed</strong>{result.truncated&&<p>Result preview truncated.</p>}{result.sets.length===0&&<p>No returned rows.</p>}{result.sets.map((s,i)=><div key={i} style={{overflow:'auto'}}><strong>Result {i+1}</strong><table className="hex-backup-table"><thead><tr>{s.columns.map((c,j)=><th key={j}>{c}</th>)}</tr></thead><tbody>{s.rows.map((r,j)=><tr key={j}>{r.map((v,k)=><td key={k}>{v===null?'NULL':v}</td>)}</tr>)}</tbody></table></div>)}</>}</section>;
}
