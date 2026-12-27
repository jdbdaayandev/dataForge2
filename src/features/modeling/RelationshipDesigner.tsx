import {useState} from 'react';
import {Button,Dialog,Input,Select} from '../../components/ui';
import {displayType,type ModelTable} from './model-schema';
import {actions,foreignKeyPairs,validateForeignKey,type ForeignKey,type ColumnPair} from './model-relationships';
export default function RelationshipDesigner({child,parent,initial,names,onSave,onClose}:{child:ModelTable;parent:ModelTable;initial?:ForeignKey;names:string[];onSave:(f:ForeignKey)=>void;onClose:()=>void}){
 const [draft,setDraft]=useState<ForeignKey>(()=>initial??{name:`fk_${child.name}_${parent.name}`.slice(0,64),childColumn:'',parentColumn:parent.columns.find(c=>c.primary)?.id??'',onDelete:'RESTRICT',onUpdate:'RESTRICT'});
 const [pairs,setPairs]=useState<ColumnPair[]>(()=>foreignKeyPairs(draft));
 const [error,setError]=useState('');
 const update=(i:number,key:keyof ColumnPair,value:string)=>setPairs(old=>old.map((p,j)=>j===i?{...p,[key]:value}:p));
 const save=()=>{const f:ForeignKey={...draft,...pairs[0],pairs:pairs.length>1?pairs:undefined,name:draft.name.trim()};const issue=validateForeignKey(f,child,parent,names);if(issue)setError(issue);else onSave(f);};
 const options=(table:ModelTable)=>[{value:'',label:'Select column'},...table.columns.map(c=>({value:c.id,label:`${c.name} · ${displayType(c)}`}))];
 return <Dialog open title="Foreign key designer" size="default" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Apply</Button></>}><div className="hex-model-editor hex-model-fk">
 <label>Constraint name<Input size="compact" value={draft.name} maxLength={64} onChange={e=>setDraft(d=>({...d,name:e.target.value}))}/></label>
 {pairs.map((pair,i)=><div key={i} className="hex-model-fk-pair"><label>Child {i+1} · {child.name}<Select size="compact" label={`Child column ${i+1}`} value={pair.childColumn} options={options(child)} onChange={value=>update(i,'childColumn',value)}/></label><label>Referenced {i+1} · {parent.name}<Select size="compact" label={`Referenced column ${i+1}`} value={pair.parentColumn} options={options(parent)} onChange={value=>update(i,'parentColumn',value)}/></label><div className="hex-model-fk-pair-actions"><Button size="compact" disabled={i===0} onClick={()=>setPairs(old=>{const next=[...old];[next[i-1],next[i]]=[next[i],next[i-1]];return next;})}>Move up</Button><Button size="compact" disabled={pairs.length===1} onClick={()=>setPairs(old=>old.filter((_,j)=>j!==i))}>Remove</Button></div></div>)}
 <div className="hex-model-fk-pair-actions"><Button size="compact" disabled={pairs.length>=16} onClick={()=>setPairs(old=>[...old,{childColumn:'',parentColumn:''}])}>Add column pair</Button></div>
 {(['onDelete','onUpdate'] as const).map(k=><label key={k}>{k==='onDelete'?'ON DELETE':'ON UPDATE'}<Select size="compact" label={k} value={draft[k]} options={actions.map(a=>({value:a,label:a}))} onChange={value=>setDraft(d=>({...d,[k]:value as ForeignKey[typeof k]}))}/></label>)}{error&&<p role="alert">{error}</p>}<small>Reference a complete primary or unique key in key order. No SQL is executed.</small></div></Dialog>;
}
