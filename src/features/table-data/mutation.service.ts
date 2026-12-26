import { publishDatabaseChange } from '../explorer/metadata-events';
import { invoke } from '@tauri-apps/api/core';
import type { ObjectTab } from '../workspace/useWorkspace';
import type { QueryCell } from '../query/query.service';
import type { TableDraft } from './table-drafts';
type Values = Record<string,string|null>;
type Operation = {kind:'insert';values:Values}|{kind:'update';key:Values;values:Values;original:Values}|{kind:'delete';key:Values;original:Values};
function value(c:QueryCell):string|null { if(c.kind==='hex') throw new Error('Binary values are not supported for grid save.'); return c.kind==='null'?null:c.value; }
export function buildOperations(d:TableDraft):Operation[]{
    const ops:Operation[]=[];
    const cols=d.original.columns;
    function key(row:number):Values {return Object.fromEntries(d.metadata.primaryKey.map(k=>{const c=d.original.rows[row]?.[cols.findIndex(x=>x.name===k)];if(c?.kind!=='text')throw new Error('Invalid primary key.');return [k,c.value];}));}
    const updates=new Map<number,Values>();
    for(const entry of d.changed){const [r,c]=entry.split(':').map(Number);if(d.deleted?.has(r))continue;const v=updates.get(r)??Object.create(null) as Values;v[cols[c].name]=value(d.result.rows[r][c]);updates.set(r,v);}
    for(const [r,values] of updates){const original=Object.fromEntries(Object.keys(values).map(k=>[k,value(d.original.rows[r][cols.findIndex(c=>c.name===k)])]));ops.push({kind:'update',key:key(r),values,original});}
    for(const r of d.deleted??[]){const original=Object.fromEntries(cols.map((c,i)=>[c.name,value(d.original.rows[r][i])]));ops.push({kind:'delete',key:key(r),original});}
    for(const row of d.inserted??[])ops.push({kind:'insert',values:Object.fromEntries(Object.entries(row).map(([k,v])=>[k,value(v)]))});
    return ops;
}
export function saveRows(tab:ObjectTab,draft:TableDraft){return invoke<void>('database_mysql_save_rows',{input:{connectionId:tab.connectionId,database:tab.database,table:tab.name,operations:buildOperations(draft)}}).then(()=>publishDatabaseChange(tab.connectionId,'data',tab.id),error=>{publishDatabaseChange(tab.connectionId,'data');throw error;});}
