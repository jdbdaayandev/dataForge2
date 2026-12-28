import { createAdvancedTransferPlan, type AdvancedTransferPlan } from './advanced-transfer-plan';
export interface TransferProfile { readonly id:string; readonly name:string; readonly plan:AdvancedTransferPlan }
export interface ProfileStorage { getItem(key:string):string|null; setItem(key:string,value:string):void }
const KEY='hexora.advanced-transfer-profiles.v1';
const LIMIT=1024*1024;
function validate(p:TransferProfile):TransferProfile {
 if(!p || typeof p.id!=='string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(p.id) || typeof p.name!=='string' || !p.name.trim() || p.name.length>100 || /[\x00-\x1f\x7f]/.test(p.name)) throw Error('Invalid transfer profile.');
 return Object.freeze({id:p.id,name:p.name.trim(),plan:createAdvancedTransferPlan(p.plan)});
}
function normalize(items:TransferProfile[]):readonly TransferProfile[] {
 if(!Array.isArray(items)||items.length>100) throw Error('Invalid profile collection.');
 const result=items.map(validate);
 if(new Set(result.map(p=>p.id)).size!==result.length || new Set(result.map(p=>p.name.toLowerCase())).size!==result.length) throw Error('Duplicate profile ID or name.');
 return Object.freeze(result);
}
export function createTransferProfileStore(storage:ProfileStorage){
 function list():readonly TransferProfile[]{
  const raw=storage.getItem(KEY); if(raw===null)return Object.freeze([]);
  if(raw.length>LIMIT)throw Error('Profile storage exceeds limit.');
  const data=JSON.parse(raw); if(!data||data.version!==1)throw Error('Unsupported profile storage version.');
  return normalize(data.profiles);
 }
 function write(items:TransferProfile[]){const profiles=normalize(items);const raw=JSON.stringify({version:1,profiles});if(raw.length>LIMIT)throw Error('Profile storage exceeds limit.');storage.setItem(KEY,raw);return profiles;}
 return {list,save(profile:TransferProfile){const p=validate(profile);return write([...list().filter(x=>x.id!==p.id),p]);},remove(id:string){return write(list().filter(x=>x.id!==id));},get(id:string){return list().find(x=>x.id===id);}};
}
