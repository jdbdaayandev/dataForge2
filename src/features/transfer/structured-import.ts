export type StructuredRows={columns:string[];rows:(string|null)[][]};
export function normalizeRows(records:unknown):StructuredRows{
 if(!Array.isArray(records)||!records.length||records.length>100000)throw Error('Expected 1–100,000 records');
 const columns=new Set<string>();
 for(const r of records){if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Expected objects');for(const k of Object.keys(r))columns.add(k);if(columns.size>512)throw Error('Too many columns');}
 const names=[...columns];if(!names.length||names.length*records.length>1000000)throw Error('Structured import exceeds cell limit');
 return {columns:names,rows:records.map(r=>names.map(k=>{if(!Object.prototype.hasOwnProperty.call(r,k))return null;const v=r[k];if(v===null)return null;if(typeof v==='number'&&(!Number.isFinite(v)||!Number.isSafeInteger(v)&&Number.isInteger(v)))throw Error('Unsafe numeric value; use a string');return typeof v==='string'?v:JSON.stringify(v);}))};
}
export function normalizeSheet(raw:unknown[][]):StructuredRows{
 if(raw.length<2||raw.length>100001)throw Error('Expected headers and 1–100,000 records');
 const columns=raw[0].map(v=>String(v??'').trim());if(!columns.length||columns.length>512||columns.some(v=>!v)||new Set(columns).size!==columns.length||columns.length*raw.length>1000000)throw Error('Invalid or duplicate Excel headers');
 return {columns,rows:raw.slice(1).map(r=>columns.map((_,i)=>r[i]==null?null:String(r[i])))};
}
