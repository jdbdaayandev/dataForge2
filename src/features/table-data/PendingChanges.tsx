import { Button } from '../../components/ui';
import { useState } from 'react';
import { Undo2, X } from 'lucide-react';
import type { QueryCell } from '../query/query.service';
import type { TableDraft } from './table-drafts';
import { listChanges, undoChange, type Change } from './pending-changes';
const display=(cell:QueryCell|undefined)=>cell===undefined?'DEFAULT':cell.kind==='null'?'NULL':cell.kind==='hex'?'0x'+cell.value:JSON.stringify(cell.value);
export default function PendingChanges({draft,busy,onChange,onClose}:{draft:TableDraft;busy:boolean;onChange:(draft:TableDraft)=>void;onClose:()=>void}) {
    const [filter,setFilter]=useState<'all'|Change['kind']>('all');
    const changes=listChanges(draft);
    const visible=changes.filter(c=>filter==='all'||c.kind===filter);
    function rowLabel(row:number){
        const keys=draft.metadata.primaryKey.map(name=>`${name}=${display(draft.original.rows[row]?.[draft.original.columns.findIndex(c=>c.name===name)])}`);
        return keys.join(', ')||`Loaded row ${row+1}`;
    }
    return <section className="df-pending" aria-label="Pending changes">
        <header><strong>Pending changes ({changes.length})</strong><span>Not saved</span><Button size="compact" variant="ghost" type="button" aria-label="Hide pending changes" onClick={onClose}><X size={12}/></Button></header>
        <div className="df-pending-filters">{(['all','insert','update','delete'] as const).map(k=><Button size="compact" variant="outline" type="button" key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{k==='all'?'All':k==='insert'?'Inserts':k==='update'?'Cell edits':'Deletes'} ({k==='all'?changes.length:changes.filter(c=>c.kind===k).length})</Button>)}</div>
        <div className="df-pending-scroll"><table><thead><tr><th>Action</th><th>Record</th><th>Change</th><th>Undo</th></tr></thead><tbody>{visible.map(c=>{
            const key=c.kind==='insert'?`i${c.index}`:c.kind==='delete'?`d${c.row}`:`u${c.key}`;
            const detail=c.kind==='insert'?Object.entries(draft.inserted?.[c.index]??{}).map(([k,v])=>`${k}=${display(v)}`).join(', ')||'All defaults':c.kind==='delete'?'Delete entire row':`${draft.result.columns[c.col]?.name}: ${display(draft.original.rows[c.row]?.[c.col])} → ${display(draft.result.rows[c.row]?.[c.col])}${draft.deleted?.has(c.row)?' (superseded by deletion)':''}`;
            return <tr key={key}><td data-kind={c.kind}>{c.kind}</td><td>{c.kind==='insert'?`New row ${c.index+1}`:rowLabel(c.row)}</td><td className="df-pending-detail" title={detail}>{detail}</td><td><Button size="compact" variant="outline" type="button" disabled={busy} aria-label={`Undo ${c.kind} ${key}`} onClick={()=>onChange(undoChange(draft,c))}><Undo2 size={12}/></Button></td></tr>;
        })}</tbody></table>{!visible.length&&<p>No matching changes.</p>}</div>
    </section>;
}
