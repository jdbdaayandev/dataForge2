export type MaskValue = string | null;
export type MaskStrategy = {kind:'redact'} | {kind:'null'} | {kind:'constant';value:string} | {kind:'partial';keepLast:number};
export interface MaskColumn {name:string;nullable:boolean;protected:boolean;maxCharacters:number}
export interface MaskRule {column:string;strategy:MaskStrategy}
const LIMIT=1048576;
function validText(value:unknown):value is string {return typeof value==='string'&&value.length<=LIMIT;}
/** Text columns only. Unselected columns are intentionally preserved. */
export function compileMasking(columns:readonly MaskColumn[],rules:readonly MaskRule[]): (row:readonly MaskValue[])=>MaskValue[] {
 if(!Array.isArray(columns)||!columns.length||columns.length>4096||!Array.isArray(rules)||!rules.length||rules.length>columns.length)throw Error('Invalid masking plan.');
 const names=new Set<string>();
 const schema=columns.map(c=>{if(!validText(c.name)||!c.name.trim()||names.has(c.name.toLowerCase())||typeof c.nullable!=='boolean'||typeof c.protected!=='boolean'||!Number.isSafeInteger(c.maxCharacters)||c.maxCharacters<0)throw Error('Invalid column metadata.');names.add(c.name.toLowerCase());return {...c};});
 const compiled=new Map<number,MaskStrategy>();
 for(const r of rules){const i=schema.findIndex(c=>c.name===r.column);if(i<0||schema[i].protected||compiled.has(i))throw Error('Unknown, protected or duplicate masking column.');const c=schema[i],s=r.strategy;
 switch(s.kind){case 'null':if(!c.nullable)throw Error('NULL not allowed.');compiled.set(i,{kind:'null'});break;
 case 'redact':compiled.set(i,{kind:'redact'});break;
 case 'constant':if(!validText(s.value)||Array.from(s.value).length>c.maxCharacters)throw Error('Invalid replacement.');compiled.set(i,{kind:'constant',value:s.value});break;
 case 'partial':if(!Number.isInteger(s.keepLast)||s.keepLast<0||s.keepLast>32)throw Error('Invalid visible suffix length.');compiled.set(i,{kind:'partial',keepLast:s.keepLast});break;
 default:throw Error('Unsupported masking strategy.');}}
 return row=>{if(!Array.isArray(row)||row.length!==schema.length)throw Error('Invalid row width.');return Array.from(row,(v,i)=>{if(v!==null&&!validText(v))throw Error('Invalid row value.');if(v===null){if(!schema[i].nullable)throw Error('Unexpected NULL.');return null;}const s=compiled.get(i);if(!s)return v;let result:MaskValue;
 switch(s.kind){case 'null':return null;case 'constant':result=s.value;break;case 'redact':result='*'.repeat(Math.min(8,schema[i].maxCharacters));break;case 'partial':{const chars=Array.from(v);const keep=Math.min(s.keepLast,Math.max(0,chars.length-1));result='*'.repeat(chars.length-keep)+(keep?chars.slice(-keep).join(''):'');break;}}
 if(Array.from(result).length>schema[i].maxCharacters)throw Error('Masked value exceeds column capacity.');return result;});};
}
