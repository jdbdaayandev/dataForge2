import type { MaskColumn, MaskValue } from './masking-engine';

export type SyntheticKind = 'name' | 'email' | 'phone' | 'address' | 'birth-date' | 'identifier';
export interface SyntheticRule { column: string; kind: SyntheticKind }
const first = ['Amihan', 'Luntian', 'Mayari', 'Tala', 'Sinag'];
const last = ['Sample', 'Demo', 'Test'];
const capacities: Record<SyntheticKind, number> = {name:14,email:34,phone:12,address:21,'birth-date':10,identifier:21};
function token(): string {
 const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
function pick<T>(values: readonly T[]): T {
 const n=globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
 return values[n % values.length];
}
function generate(kind: SyntheticKind): string {
 switch(kind){
 case 'name': return `${pick(first)} ${pick(last)}`;
 case 'email': return `test-${token()}@example.test`;
 case 'phone': return '09XX-XXX-XXXX';
 case 'address': return 'Test Street, Demo City';
 case 'birth-date': return `${pick(['1980','1990','2000'])}-${pick(['01','04','07','10'])}-${pick(['05','12','19','26'])}`;
 case 'identifier': return `TEST-${token()}`;
 }
}
/** Random synthetic text only; never writes to a database. NULLs are preserved. */
export function compileSyntheticReplacement(columns: readonly MaskColumn[], rules: readonly SyntheticRule[]): (row: readonly MaskValue[])=>MaskValue[] {
 if(!Array.isArray(columns)||!columns.length||columns.length>4096||!Array.isArray(rules)||!rules.length||rules.length>columns.length)throw Error('Invalid synthetic plan.');
 const names=new Set<string>();
 const schema=columns.map(c=>{if(typeof c.name!=='string'||!c.name.trim()||names.has(c.name.toLowerCase())||typeof c.nullable!=='boolean'||typeof c.protected!=='boolean'||!Number.isSafeInteger(c.maxCharacters)||c.maxCharacters<0)throw Error('Invalid column metadata.');names.add(c.name.toLowerCase());return {...c};});
 const selected=new Map<number,SyntheticKind>();
 for(const r of rules as readonly SyntheticRule[]){const i=schema.findIndex(c=>c.name===r.column);if(i<0||schema[i].protected||selected.has(i))throw Error('Unknown, protected or duplicate column.');if(!Object.prototype.hasOwnProperty.call(capacities,r.kind)||schema[i].maxCharacters<capacities[r.kind])throw Error('Unsupported replacement or insufficient capacity.');selected.set(i,r.kind);}
 return row=>{
 if(!Array.isArray(row)||row.length!==schema.length)throw Error('Invalid row width.');
 return Array.from(row,(v,i)=>{if(v===null){if(!schema[i].nullable)throw Error('Unexpected NULL.');return null;}if(typeof v!=='string'||v.length>1048576)throw Error('Invalid row value.');const kind=selected.get(i);if(!kind)return v;const result=generate(kind);if(result===v)throw Error('Synthetic value matches original.');if(Array.from(result).length>schema[i].maxCharacters)throw Error('Replacement exceeds capacity.');return result;});
 };
}
