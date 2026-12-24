import type { TableDraft } from './table-drafts';
export type Change = {kind:'update'; row:number; col:number; key:string} | {kind:'delete'; row:number} | {kind:'insert'; index:number};
export function listChanges(draft:TableDraft):Change[] {
    const changes:Change[]=[];
    for(const key of draft.changed){
        const [row,col]=key.split(':').map(Number);
        if(draft.original.rows[row]?.[col] && draft.result.rows[row]?.[col]) changes.push({kind:'update',row,col,key});
    }
    for(const row of draft.deleted??[]) changes.push({kind:'delete',row});
    for(let index=0;index<(draft.inserted?.length??0);index++) changes.push({kind:'insert',index});
    return changes;
}
export function undoChange(draft:TableDraft, change:Change):TableDraft {
    if(change.kind==='insert') return {...draft,inserted:(draft.inserted??[]).filter((_,i)=>i!==change.index)};
    if(change.kind==='delete') {const deleted=new Set(draft.deleted);deleted.delete(change.row);return {...draft,deleted};}
    const changed=new Set(draft.changed);
    const original=draft.original.rows[change.row]?.[change.col];
    if(!original || !changed.delete(change.key)) return draft;
    const rows=draft.result.rows.map((row,i)=>i===change.row?row.map((cell,j)=>j===change.col?original:cell):row);
    return {...draft,changed,result:{...draft.result,rows}};
}
