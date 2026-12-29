import {useState} from 'react';
import {Button,Input,Select, Textarea } from '../../components/ui';
import {generateViewSql,type ViewDraft} from './view-designer';
const options=(values:string[])=>values.map(value=>({value,label:value}));
export default function ViewDesigner({database,name,onClose}:{database:string;name:string;onClose:()=>void}) {
 const [draft,setDraft]=useState<ViewDraft>({database,name:'',select:'SELECT 1 AS value',algorithm:'UNDEFINED',security:'INVOKER',checkOption:'NONE',mode:'CREATE'});
 const [status,setStatus]=useState('');
 function update(key:keyof ViewDraft,value:string){setDraft(previous=>({...previous,[key]:value,...(key==='mode'?{name:value==='ALTER'?name:''}:{})}));setStatus('');}
 let sql='',error='';try{sql=generateViewSql(draft)}catch(e){error=e instanceof Error?e.message:String(e)}
 return <div className="hx-procedure-form hx-view-designer"><strong>View Designer — {database}</strong>
 <Select size="compact" label="Operation" value={draft.mode} options={options(['CREATE','ALTER'])} onChange={v=>update('mode',v)}/>
 <label>View name <Input size="compact" value={draft.name} disabled={draft.mode==='ALTER'} onChange={e=>update('name',e.target.value)}/></label>
 <Select size="compact" label="Algorithm" value={draft.algorithm} options={options(['UNDEFINED','MERGE','TEMPTABLE'])} onChange={v=>update('algorithm',v)}/>
 <Select size="compact" label="SQL security" value={draft.security} options={options(['INVOKER','DEFINER'])} onChange={v=>update('security',v)}/>
 <Select size="compact" label="Check option" value={draft.checkOption} options={options(['NONE','LOCAL','CASCADED'])} onChange={v=>update('checkOption',v)}/>
 <label htmlFor="hx-view-select">SELECT definition</label><Textarea id="hx-view-select" rows={5} value={draft.select} onChange={e=>update('select',e.target.value)}/>
 {error?<p role="status">{error}</p>:<pre>{sql}</pre>}
 <p>Preview only. ALTER replaces the view definition; verify dependencies, definer and privileges before running SQL in the query editor. Server validation is required.</p>
 {status&&<p role="status">{status}</p>}<div><Button size="compact" onClick={onClose}>Close</Button> <Button size="compact" disabled={!sql} onClick={()=>{void navigator.clipboard.writeText(sql).then(()=>setStatus('SQL copied')).catch(()=>setStatus('Copy failed'))}}>Copy SQL</Button></div></div>;
}
