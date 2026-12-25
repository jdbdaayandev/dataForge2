import { useSyncExternalStore } from 'react';
type Action = 'database.backup'|'database.restore'|'database.refresh'|'data.import'|'data.export';
type Target = {connectionId:string;schema:string;table?:string};
type Entry = {backup:()=>void;restore:()=>void;refresh:()=>void;importTable:(table:string)=>void;exportTable:(table:string)=>void};
const entries = new Map<string,Entry>();
const listeners = new Set<()=>void>();
let target:Target|null=null;
let version=0;
const key=(c:string,s:string)=>JSON.stringify([c,s]);
function notify(){version++;listeners.forEach(fn=>fn());}
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
export function selectToolbarTarget(next:Target|null){target=next;notify();}
export function registerToolbarDatabase(c:string,s:string,entry:Entry){const k=key(c,s);entries.set(k,entry);notify();return ()=>{if(entries.get(k)===entry){entries.delete(k);notify();}};}
export function useToolbarHandlers(connected:(id:string)=>boolean,visible:boolean):Partial<Record<Action,()=>void>>{
 useSyncExternalStore(subscribe,()=>version,()=>version);
 const t=target;if(!visible||!t||!connected(t.connectionId)||!entries.has(key(t.connectionId,t.schema)))return {};
 const run=(action:Action)=>()=>{if(target!==t||!connected(t.connectionId))return;const e=entries.get(key(t.connectionId,t.schema));if(!e)return;switch(action){case 'database.backup':e.backup();break;case 'database.restore':e.restore();break;case 'database.refresh':e.refresh();break;case 'data.import':if(t.table)e.importTable(t.table);break;case 'data.export':if(t.table)e.exportTable(t.table);break;}};
 return {'database.backup':run('database.backup'),'database.restore':run('database.restore'),'database.refresh':run('database.refresh'),...(t.table?{'data.import':run('data.import'),'data.export':run('data.export')}: {})};
}
