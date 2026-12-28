import type { SyntheticKind } from './synthetic-engine';
import type { ColumnRef, Relationship } from './relationship-engine';
export type ProfileRule = ColumnRef & ({kind:'redact'|'null'|'relationship'}|{kind:'partial';keepLast:number}|{kind:'synthetic';replacement:SyntheticKind}|{kind:'pseudonym';scope:string;format:'token'|'email'});
export interface AnonymizationProfile {version:1;id:string;name:string;rules:ProfileRule[];relationships:Relationship[]}
export interface ProfileStorage {getItem(key:string):string|null;setItem(key:string,value:string):void}
const KEY='hexora.anonymization.profiles.v1', MAX=2*1024*1024;
function obj(v:unknown,keys:string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error('Unexpected profile fields.');return v as Record<string,unknown>;}
function str(v:unknown,max=256):string{if(typeof v!=='string'||!v.trim()||v.length>max||/[\x00-\x1f\x7f]/.test(v))throw Error('Invalid profile text.');return v;}
function arr(v:unknown,max:number):unknown[]{if(!Array.isArray(v)||v.length>max)throw Error('Invalid profile list.');return v;}
function ref(v:unknown):ColumnRef{const r=obj(v,['table','column']);return {table:str(r.table),column:str(r.column)};}
const key=(r:ColumnRef)=>JSON.stringify([r.table.toLowerCase(),r.column.toLowerCase()]);
export function validateAnonymizationProfile(value:unknown):AnonymizationProfile{
 const p=obj(value,['version','id','name','rules','relationships']);if(p.version!==1)throw Error('Unsupported profile version.');const id=str(p.id,80);if(!/^[a-zA-Z0-9_-]+$/.test(id))throw Error('Invalid profile ID.');
 const seen=new Set<string>();const rules=arr(p.rules,4096).map((v):ProfileRule=>{const r=obj(v,['table','column','kind','keepLast','replacement','scope','format']);const base=ref({table:r.table,column:r.column});const k=key(base);if(seen.has(k))throw Error('Duplicate rule.');seen.add(k);
 switch(r.kind){case 'redact':case 'null':case 'relationship':obj(v,['table','column','kind']);return {...base,kind:r.kind};case 'partial':obj(v,['table','column','kind','keepLast']);if(typeof r.keepLast!=='number'||!Number.isInteger(r.keepLast)||r.keepLast<0||r.keepLast>32)throw Error('Invalid suffix.');return {...base,kind:r.kind,keepLast:r.keepLast};case 'synthetic':obj(v,['table','column','kind','replacement']);if(!['name','email','phone','address','birth-date','identifier'].includes(r.replacement as string))throw Error('Invalid synthetic kind.');return {...base,kind:r.kind,replacement:r.replacement as SyntheticKind};case 'pseudonym':obj(v,['table','column','kind','scope','format']);if(r.format!=='token'&&r.format!=='email')throw Error('Invalid pseudonym format.');return {...base,kind:r.kind,scope:str(r.scope),format:r.format};default:throw Error('Unsupported profile rule.');}});
 if(!rules.length)throw Error('Empty profile.');const edges=new Set<string>();const relationships=arr(p.relationships,10000).map(v=>{const l=obj(v,['parent','child']);const parent=ref(l.parent),child=ref(l.child);const a=key(parent),b=key(child),k=JSON.stringify([a,b].sort());if(a===b||edges.has(k))throw Error('Duplicate or self relationship.');edges.add(k);return {parent,child};});return {version:1,id,name:str(p.name,120),rules,relationships};
}
export function exportAnonymizationProfile(p:unknown):string{const raw=JSON.stringify(validateAnonymizationProfile(p),null,2);if(raw.length>MAX)throw Error('Profile too large.');return raw;}
export function importAnonymizationProfile(raw:string):AnonymizationProfile{if(typeof raw!=='string'||raw.length>MAX)throw Error('Profile too large.');return validateAnonymizationProfile(JSON.parse(raw));}
/** Single-window storage. Never silently replaces corrupt storage or an existing profile. */
export function createAnonymizationProfileStore(storage:ProfileStorage){
 function list():AnonymizationProfile[]{const raw=storage.getItem(KEY);if(raw===null)return [];if(raw.length>MAX)throw Error('Profile store too large.');const items=arr(JSON.parse(raw),100).map(validateAnonymizationProfile);if(new Set(items.map(p=>p.id)).size!==items.length)throw Error('Duplicate profile IDs.');return items;}
 function write(items:AnonymizationProfile[]){const raw=JSON.stringify(items);if(items.length>100||raw.length>MAX)throw Error('Profile storage limit exceeded.');storage.setItem(KEY,raw);}
 return {list,save(value:unknown,replace=false){const p=validateAnonymizationProfile(value),items=list(),i=items.findIndex(x=>x.id===p.id);if(i>=0&&!replace)throw Error('Profile already exists.');if(i>=0)items[i]=p;else items.push(p);write(items);return p;},remove(id:string){const items=list(),next=items.filter(p=>p.id!==id);if(next.length===items.length)return false;write(next);return true;}};
}
