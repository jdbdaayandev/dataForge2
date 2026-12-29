import {useState} from 'react';
import {Button,Input,Select,Checkbox, Textarea } from '../../components/ui';
import {generateEventSql,eventUnits,type EventDraft} from './event-designer';
const options=(values:readonly string[])=>values.map(value=>({value,label:value}));
export default function EventDesigner({database,onClose}:{database:string;onClose:()=>void}){
 const [draft,setDraft]=useState<EventDraft>({database,name:'',mode:'EVERY',at:'',interval:'1',unit:'DAY',starts:'',ends:'',preserve:true,enabled:false,body:'BEGIN\n    DECLARE hexora_placeholder INT DEFAULT 0;\nEND'});
 const [status,setStatus]=useState('');
 function update(p:Partial<EventDraft>){setDraft(d=>({...d,...p}));setStatus('');}
 let sql='',error='';try{sql=generateEventSql(draft)}catch(e){error=e instanceof Error?e.message:String(e)}
 return <div className="hx-procedure-form hx-view-designer"><strong>Event Designer — {database}</strong>
 <label>Name <Input size="compact" value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
 <Select size="compact" label="Schedule" value={draft.mode} options={options(['AT','EVERY'])} onChange={mode=>update({mode})}/>
 {draft.mode==='AT'?<label>Run at <Input size="compact" type="datetime-local" value={draft.at} onChange={e=>update({at:e.target.value})}/></label>:<><label>Interval <Input size="compact" value={draft.interval} onChange={e=>update({interval:e.target.value})}/></label><Select size="compact" label="Unit" value={draft.unit} options={options(eventUnits)} onChange={unit=>update({unit})}/><label>Starts (optional) <Input size="compact" type="datetime-local" value={draft.starts} onChange={e=>update({starts:e.target.value})}/></label><label>Ends (optional) <Input size="compact" type="datetime-local" value={draft.ends} onChange={e=>update({ends:e.target.value})}/></label></>}
 <Checkbox size="compact" checked={draft.preserve} onChange={e=>update({preserve:e.target.checked})} label="Preserve event after completion"/>
 <Checkbox size="compact" checked={draft.enabled} onChange={e=>update({enabled:e.target.checked})} label="Enable on creation (may execute automatically)"/>
 <label>Event body<Textarea rows={8} value={draft.body} onChange={e=>update({body:e.target.value})}/></label>
 {error?<p role="status">{error}</p>:<pre>{sql}</pre>}
 <p>Preview only. Dates use the database session time zone. Verify EVENT privileges, scheduler status, future dates and body syntax before execution. Compound bodies must be sent as one CREATE statement.</p>
 {status&&<p role="status">{status}</p>}<div><Button size="compact" onClick={onClose}>Close</Button> <Button size="compact" disabled={!sql} onClick={()=>{void navigator.clipboard.writeText(sql).then(()=>setStatus('SQL copied')).catch(()=>setStatus('Copy failed'))}}>Copy SQL</Button></div></div>;
}
