import {useState} from 'react';
import {Button,Input,Select, Textarea } from '../../components/ui';
import {generateFunctionSql,type FunctionDraft,type FunctionParameter} from './function-designer';
const options=(values:string[])=>values.map(value=>({value,label:value}));
export default function FunctionDesigner({database,onClose}:{database:string;onClose:()=>void}) {
 const [draft,setDraft]=useState<FunctionDraft>({database,name:'',parameters:[],returnType:'INT',security:'INVOKER',access:'CONTAINS SQL',deterministic:false,body:'RETURN 1',comment:''});
 const [status,setStatus]=useState('');
 function update(p:Partial<FunctionDraft>){setDraft(d=>({...d,...p}));setStatus('');}
 function parameter(i:number,p:Partial<FunctionParameter>){update({parameters:draft.parameters.map((v,j)=>i===j?{...v,...p}:v)});}
 let sql='',error='';try{sql=generateFunctionSql(draft)}catch(e){error=e instanceof Error?e.message:String(e)}
 return <div className="hx-procedure-form hx-view-designer"><strong>Function Designer — {database}</strong>
 <label>Name <Input size="compact" value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
 <Select size="compact" label="SQL security" value={draft.security} options={options(['INVOKER','DEFINER'])} onChange={security=>update({security})}/>
 <Select size="compact" label="Data access" value={draft.access} options={options(['CONTAINS SQL','NO SQL','READS SQL DATA','MODIFIES SQL DATA'])} onChange={access=>update({access})}/>
 <label><input type="checkbox" checked={draft.deterministic} onChange={e=>update({deterministic:e.target.checked})}/> Deterministic</label>
 <label>Comment <Input size="compact" value={draft.comment} onChange={e=>update({comment:e.target.value})}/></label>
 <label>Return type <Input size="compact" value={draft.returnType} onChange={e=>update({returnType:e.target.value})}/></label><strong>Parameters</strong>{draft.parameters.map((p,i)=><div key={i}><Input size="compact" placeholder="Parameter name" value={p.name} onChange={e=>parameter(i,{name:e.target.value})}/><Input size="compact" placeholder="SQL type" value={p.type} onChange={e=>parameter(i,{type:e.target.value})}/><Button size="compact" onClick={()=>update({parameters:draft.parameters.filter((_,j)=>i!==j)})}>Remove</Button></div>)}
 <Button size="compact" onClick={()=>update({parameters:[...draft.parameters,{name:`p_${draft.parameters.length+1}`,type:'INT'}]})}>Add parameter</Button>
 <label>Routine body<Textarea rows={8} value={draft.body} onChange={e=>update({body:e.target.value})}/></label>
 {error?<p role="status">{error}</p>:<pre>{sql}</pre>}
 <p>Preview only. Review the complete SQL and validate on the server. Routine characteristics are declarations, not enforcement. Compound bodies require a client that sends the entire CREATE statement together.</p>
 {status&&<p role="status">{status}</p>}<div><Button size="compact" onClick={onClose}>Close</Button> <Button size="compact" disabled={!sql} onClick={()=>{void navigator.clipboard.writeText(sql).then(()=>setStatus('SQL copied')).catch(()=>setStatus('Copy failed'))}}>Copy SQL</Button></div></div>;
}
