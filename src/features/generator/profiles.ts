import {validate,type Config} from './generator';
export type Profile={name:string;config:Config};
export const PROFILE_KEY='hexora.generator.profiles.v1';
const MAX=50, LIMIT=2_000_000;
const rules=['min','max','precision','start','end','values','nullPercent','emailDomain','emailFormat','passwordHash'];
export function cleanName(name:string){const n=name.trim();if(!n||n.length>80||/[\x00-\x1f\x7f]/.test(n))throw Error('Profile name must contain 1–80 printable characters.');return n;}
export function copyConfig(c:Config):Config{if(!c||typeof c.table!=='string'||!Array.isArray(c.fields)||c.fields.length>32||c.schema!==undefined)throw Error('Only manual single-table configurations are supported.');const fields=c.fields.map(f=>{if(!f||typeof f.name!=='string'||typeof f.kind!=='string')throw Error('Invalid profile field.');const r=f.rules;if(r!==undefined&&(!r||typeof r!=='object'||Array.isArray(r)||Object.entries(r).some(([k,v])=>!rules.includes(k)||typeof v!=='string'||v.length>4096)))throw Error('Invalid profile rules.');return {name:f.name,kind:f.kind,...(r?{rules:{...r}}:{})};});const next={table:c.table,rows:c.rows,seed:c.seed,fields};validate(next);return next;}
export function decodeProfiles(raw:string|null):Profile[]{if(raw===null)return [];if(raw.length>LIMIT)throw Error('Profile storage exceeds size limit.');const data=JSON.parse(raw);if(data?.version!==1||!Array.isArray(data.profiles)||data.profiles.length>MAX)throw Error('Invalid profile storage.');const result:Profile[]=data.profiles.map((p:Profile)=>({name:cleanName(p.name),config:copyConfig(p.config)}));if(new Set(result.map(p=>p.name.toLowerCase())).size!==result.length)throw Error('Duplicate profile names.');return result;}
export function changeProfiles(items:Profile[],action:'save'|'rename'|'duplicate'|'delete',name:string,selected:string,config:Config):Profile[]{const old=items.find(p=>p.name===selected);if(action!=='save'&&!old)throw Error('Select a profile first.');if(action==='delete')return items.filter(p=>p!==old);const n=cleanName(name);if(items.some(p=>p.name.toLowerCase()===n.toLowerCase()&&(action!=='rename'||p!==old)))throw Error('Profile name already exists.');const next=action==='rename'?items.map(p=>p===old?{...p,name:n}:p):[...items,{name:n,config:copyConfig(action==='duplicate'?old!.config:config)}];if(next.length>MAX)throw Error('Maximum 50 profiles.');return next;}
export function encodeProfiles(items:Profile[]):string{const raw=JSON.stringify({version:1,profiles:items});decodeProfiles(raw);return raw;}

export const PROFILE_FILE_LIMIT=256*1024;
export function encodeProfileFile(profile:Profile):string{
 const clean={name:cleanName(profile.name),config:copyConfig(profile.config)};
 const raw=JSON.stringify({format:'hexora.generator.profile',version:1,profile:clean},null,2);
 if(new TextEncoder().encode(raw).length>PROFILE_FILE_LIMIT)throw Error('Profile file exceeds 256 KiB.');
 return raw;
}
export function decodeProfileFile(raw:string):Profile{
 if(new TextEncoder().encode(raw).length>PROFILE_FILE_LIMIT)throw Error('Profile file exceeds 256 KiB.');
 const data=JSON.parse(raw);
 if(data?.format!=='hexora.generator.profile'||data.version!==1||!data.profile||typeof data.profile.name!=='string')throw Error('Unsupported profile file.');
 return {name:cleanName(data.profile.name),config:copyConfig(data.profile.config)};
}
export function mergeProfileFile(items:Profile[],raw:string):{items:Profile[];name:string}{
 const p=decodeProfileFile(raw);let name=p.name;let i=2;
 while(items.some(x=>x.name.toLowerCase()===name.toLowerCase())){const suffix=` (${i++})`;name=p.name.slice(0,80-suffix.length)+suffix;}
 return {items:changeProfiles(items,'save',name,'',p.config),name};
}
