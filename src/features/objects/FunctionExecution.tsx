import {useState} from 'react';
import {Button,Input,Checkbox} from '../../components/ui';
import {routinePreview} from './routine-execution';
export default function FunctionExecution({database,name}:{database:string;name:string}){
 const [values,V]=useState<(string|null)[]>([]),[notice,N]=useState('');
 let sql='',error='';try{sql=routinePreview(database,name,'function',values.map((_,i)=>({name:`p${i+1}`,mode:'IN',dataType:''})),values)}catch(e){error=String(e)}
 function change(i:number,v:string|null){V(old=>old.map((x,j)=>i===j?v:x));N('')}
 return <section className="hx-procedure-form"><strong>Function invocation preview</strong><p>Enter arguments in definition order. Verify parameter count and types against the Definition tab. Functions may have side effects. Copy to the query editor for manual review and execution.</p>{values.map((v,i)=><div key={i}><label>Argument {i+1}<Input size="compact" value={v??''} disabled={v===null} onChange={e=>change(i,e.target.value)}/></label><Checkbox size="compact" checked={v===null} onChange={e=>change(i,e.target.checked?null:'')} label="NULL"/><Button size="compact" onClick={()=>{V(old=>old.filter((_,j)=>i!==j));N('')}}>Remove</Button></div>)}<Button size="compact" onClick={()=>{V(old=>[...old,'']);N('')}}>Add argument</Button>{error?<p role="alert">{error}</p>:<pre>{sql}</pre>}<Button size="compact" disabled={!sql} onClick={()=>void navigator.clipboard.writeText(sql).then(()=>N('SQL copied')).catch(()=>N('Copy failed'))}>Copy SELECT SQL</Button>{notice&&<p role="status">{notice}</p>}</section>
}
