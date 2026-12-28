import {quoteObjectIdentifier as quote,validateObjectIdentity} from './object-identity';
export type RoutineParameter={name:string;mode:string;dataType:string};
export function routinePreview(database:string,name:string,kind:'procedure'|'function',params:RoutineParameter[],values:(string|null)[]):string {
 if(kind!=='procedure'&&kind!=='function')throw new Error('Unsupported routine kind');
 validateObjectIdentity({database,name,kind});
 if(params.length!==values.length)throw new Error('Parameter count mismatch');
 if(params.some(p=>p.mode!=='IN'))throw new Error('Only IN parameters are supported');
 if(values.some(v=>v!==null&&typeof v!=='string'))throw new Error('Invalid parameter value');
 const encoder=new TextEncoder();
 const encoded=values.map(v=>v===null?null:encoder.encode(v));
 if(encoded.reduce((n,v)=>n+(v?.length??0),0)>65536)throw new Error('Input exceeds 64 KiB');
 const args=encoded.map(v=>v===null?'NULL':`CONVERT(X'${Array.from(v,b=>b.toString(16).padStart(2,'0').toUpperCase()).join('')}' USING utf8mb4)`);
 return `${kind==='procedure'?'CALL':'SELECT'} ${quote(database)}.${quote(name)}(${args.join(', ')})`;
}
