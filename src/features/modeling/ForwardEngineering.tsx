import {useMemo,useState} from 'react';
import {Button,Dialog,Input,Select} from '../../components/ui';
import {generateModelSql} from './model-sql';

type Props={tables:Parameters<typeof generateModelSql>[0];relations:Parameters<typeof generateModelSql>[1];imported:boolean;onClose:()=>void};
export default function ForwardEngineering({tables,relations,imported,onClose}:Props){
 const [database,setDatabase]=useState('');
 const [scope,setScope]=useState('complete');
 const [status,setStatus]=useState('');
 const result=useMemo(()=>{try{return {sql:generateModelSql(tables,relations,{database,includeForeignKeys:scope==='complete'}),error:''};}catch(e){return {sql:'',error:e instanceof Error?e.message:String(e)};}},[tables,relations,database,scope]);
 const copy=async()=>{try{await navigator.clipboard.writeText(result.sql);setStatus('SQL copied.');}catch{setStatus('Clipboard unavailable. Select and copy the SQL manually.');}};
 const download=()=>{let url:string|undefined;let a:HTMLAnchorElement|undefined;try{url=URL.createObjectURL(new Blob([result.sql],{type:'text/plain;charset=utf-8'}));a=document.createElement('a');a.href=url;a.download=(database||'database-model')+'.sql';document.body.appendChild(a);a.click();setStatus('Download requested. Check your saved file.');}catch{setStatus('Unable to download SQL.');}finally{a?.remove();if(url){const savedUrl=url;setTimeout(()=>URL.revokeObjectURL(savedUrl),60000);}}};
 return <Dialog open size="wide" title="Forward Engineering" onClose={onClose} footer={<><Button onClick={onClose}>Close</Button><Button disabled={!result.sql} onClick={()=>void copy()}>Copy SQL</Button><Button variant="primary" disabled={!result.sql} onClick={download}>Export SQL</Button></>}><div className="hex-model-sql">
 <small>Generate a MySQL / MariaDB schema draft. No database changes are executed.</small>
 <label>Target database (optional)<Input size="compact" value={database} maxLength={64} placeholder="Current database" onChange={e=>{setDatabase(e.target.value);setStatus('');}}/></label>
 <Select size="compact" label="Export scope" value={scope} options={[{value:'complete',label:'Tables, indexes and foreign keys'},{value:'tables',label:'Tables and indexes only'}]} onChange={v=>{setScope(v);setStatus('');}}/>
 <small>{tables.length} tables · {scope==='complete'?relations.length:0} foreign keys · {database||'Current database'}</small>
 <small>Target database must already exist. Review server compatibility before executing. Existing tables are not dropped or replaced.</small>
 {imported&&<p role="alert">Imported models may omit indexes, attributes and constraints. Do not use this script as a schema backup.</p>}
 {result.error&&<p role="alert">{result.error}</p>}
 <textarea aria-label="Generated SQL" readOnly spellCheck={false} value={result.sql}/><small role="status">{status}</small>
 </div></Dialog>;
}
