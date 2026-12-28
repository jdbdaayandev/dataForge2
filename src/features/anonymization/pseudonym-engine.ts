import type { MaskColumn, MaskValue } from './masking-engine';

export interface PseudonymRule { column:string; scope:string; kind:'token'|'email' }
const encoder = new TextEncoder();
/** Generate a secret externally and retain it securely if repeatability is required. */
export function generatePseudonymKey(): Uint8Array {
 return globalThis.crypto.getRandomValues(new Uint8Array(32));
}
/** Exact string matching; same key, scope and kind produce the same output. No database writes. */
export async function compilePseudonymization(columns:readonly MaskColumn[], rules:readonly PseudonymRule[], secret:Uint8Array):Promise<(row:readonly MaskValue[])=>Promise<MaskValue[]>> {
 if(!(secret instanceof Uint8Array)||secret.length!==32)throw Error('A 32-byte secret is required.');
 if(!Array.isArray(columns)||!columns.length||columns.length>4096||!Array.isArray(rules)||!rules.length||rules.length>columns.length)throw Error('Invalid pseudonym plan.');
 const names=new Set<string>();
 const schema=columns.map(c=>{if(typeof c.name!=='string'||!c.name.trim()||names.has(c.name.toLowerCase())||typeof c.nullable!=='boolean'||typeof c.protected!=='boolean'||!Number.isSafeInteger(c.maxCharacters)||c.maxCharacters<0)throw Error('Invalid column metadata.');names.add(c.name.toLowerCase());return {...c};});
 const selected=new Map<number,PseudonymRule>();
 for(const r of rules as readonly PseudonymRule[]){
  const i=schema.findIndex(c=>c.name===r.column);
  if(i<0||schema[i].protected||selected.has(i))throw Error('Unknown, protected or duplicate column.');
  if(typeof r.scope!=='string'||!r.scope.trim()||r.scope.length>256||!['token','email'].includes(r.kind))throw Error('Invalid pseudonym rule.');
  if(schema[i].maxCharacters<(r.kind==='email'?45:32))throw Error('Insufficient column capacity.');
  selected.set(i,{...r});
 }
 const copy=new Uint8Array(secret);
 let key:CryptoKey;
 try {key=await globalThis.crypto.subtle.importKey('raw',copy,{name:'HMAC',hash:'SHA-256'},false,['sign']);} finally {copy.fill(0);}
 return async row=>{
  if(!Array.isArray(row)||row.length!==schema.length)throw Error('Invalid row width.');
  const result:MaskValue[]=[];
  for(let i=0;i<schema.length;i++){
   const v=row[i];if(v===null){if(!schema[i].nullable)throw Error('Unexpected NULL.');result.push(null);continue;}
   if(typeof v!=='string'||v.length>1048576)throw Error('Invalid row value.');
   const r=selected.get(i);if(!r){result.push(v);continue;}
   const digest=await globalThis.crypto.subtle.sign('HMAC',key,encoder.encode(JSON.stringify(['hexora-pseudonym-v1',r.scope,r.kind,v])));
   const token=Array.from(new Uint8Array(digest).subarray(0,16),b=>b.toString(16).padStart(2,'0')).join('');
   const replacement=r.kind==='email'?`${token}@example.test`:token;
   if(replacement===v)throw Error('Pseudonym matches original.');
   result.push(replacement);
  }
  return result;
 };
}
