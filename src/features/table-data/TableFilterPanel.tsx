import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Select, Input, Button } from '../../components/ui';
import type { TableMetadata } from './table-metadata';
import { emptyView, type TableView, type FilterOperator } from './table-filter';
const operators: {value:FilterOperator;label:string}[]=[{value:'eq',label:'Equals'},{value:'contains',label:'Contains'},{value:'gt',label:'Greater than'},{value:'lt',label:'Less than'},{value:'null',label:'Is NULL'},{value:'notnull',label:'Is not NULL'}];
export default function TableFilterPanel({metadata,view,disabled,onApply}:{metadata:TableMetadata;view:TableView;disabled:boolean;onApply:(view:TableView)=>void}) {
    const [draft,setDraft]=useState(view);
    const columns=metadata.columns.map(c=>({value:c.name,label:c.name}));
    function update(i:number,patch:Partial<TableView['filters'][number]>){setDraft(d=>({...d,filters:d.filters.map((r,j)=>i===j?{...r,...patch}:r)}));}
    return <div className="df-server-filter"><fieldset disabled={disabled}><legend>Entire table · All conditions (AND)</legend>
        {draft.filters.map((f,i)=><div className="df-server-filter-row" key={i}>
            <Select size="compact" label="Column" value={f.column} options={columns} disabled={disabled} onChange={column=>update(i,{column})}/>
            <Select size="compact" label="Operator" value={f.operator} options={operators} disabled={disabled} onChange={value=>{const operator=operators.find(o=>o.value===value)?.value;if(operator)update(i,{operator});}}/>
            <Input size="compact" aria-label="Filter value" disabled={disabled||f.operator==='null'||f.operator==='notnull'} value={f.value} onChange={e=>update(i,{value:e.target.value})}/>
            <Button size="compact" variant="outline" aria-label="Remove condition" title="Remove condition" onClick={()=>setDraft(d=>({...d,filters:d.filters.filter((_,j)=>i!==j)}))}><X size={12}/></Button>
        </div>)}
        <div className="df-server-filter-row"><Button size="compact" variant="outline" disabled={draft.filters.length>=10||!columns.length} onClick={()=>setDraft(d=>({...d,filters:[...d.filters,{column:columns[0].value,operator:'eq',value:''}]}))}><Plus size={12}/>Condition</Button>
        <span>Sort</span><Select size="compact" label="Sort column" value={draft.sort} options={[{value:'',label:'Primary key / default'},...columns]} disabled={disabled} onChange={sort=>setDraft(d=>({...d,sort}))}/>
        <Select size="compact" label="Sort direction" value={draft.descending?'desc':'asc'} options={[{value:'asc',label:'Ascending'},{value:'desc',label:'Descending'}]} disabled={disabled||!draft.sort} onChange={direction=>setDraft(d=>({...d,descending:direction==='desc'}))}/>
        <Button size="compact" variant="outline" onClick={()=>onApply(draft)}>Apply</Button><Button size="compact" variant="outline" onClick={()=>{const next=emptyView();setDraft(next);onApply(next);}}>Clear</Button></div>
    </fieldset></div>;
}
