import {useState} from 'react';
import {Button,Input,Select, Textarea } from '../../components/ui';
import {generateTriggerSql,type TriggerDraft} from './trigger-designer';
const options=(values:string[])=>values.map(value=>({value,label:value}));
export default function TriggerDesigner({database,onClose}:{database:string;onClose:()=>void}) {
 const [draft,setDraft]=useState<TriggerDraft>({database,name:'',table:'',timing:'BEFORE',event:'INSERT',body:'BEGIN\n    DECLARE hexora_placeholder INT DEFAULT 0;\nEND'});
 const [status,setStatus]=useState('');
 function update(p:Partial<TriggerDraft>){setDraft(d=>({...d,...p}));setStatus('');}
 let sql='',error='';try{sql=generateTriggerSql(draft)}catch(e){error=e instanceof Error?e.message:String(e)}
 return <div className="hx-procedure-form hx-view-designer"><strong>Trigger Designer — {database}</strong>
 <label>Name <Input size="compact" value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
 <label>Table <Input size="compact" value={draft.table} onChange={e=>update({table:e.target.value})}/></label>
 <Select size="compact" label="Timing" value={draft.timing} options={options(['BEFORE','AFTER'])} onChange={timing=>update({timing})}/>
 <Select size="compact" label="Event" value={draft.event} options={options(['INSERT','UPDATE','DELETE'])} onChange={event=>update({event})}/>
 <p>{draft.event==='INSERT'?'NEW is available; OLD is not.':draft.event==='DELETE'?'OLD is available; NEW is not.':'OLD and NEW are available.'} {draft.timing==='BEFORE'&&draft.event!=='DELETE'?'NEW column values may be assigned in this trigger.':'Row values are read-only in this trigger.'}</p>
 <label>Trigger body<Textarea rows={8} value={draft.body} onChange={e=>update({body:e.target.value})}/></label>
 {error?<p role="status">{error}</p>:<pre>{sql}</pre>}
 <p>Preview only. Replace the starter body and review SQL before execution. Triggers run automatically on matching row changes. Validate table, columns, privileges and server compatibility separately. Compound bodies require a client that sends the entire CREATE statement together.</p>
 {status&&<p role="status">{status}</p>}<div><Button size="compact" onClick={onClose}>Close</Button> <Button size="compact" disabled={!sql} onClick={()=>{void navigator.clipboard.writeText(sql).then(()=>setStatus('SQL copied')).catch(()=>setStatus('Copy failed'))}}>Copy SQL</Button></div></div>;
}
