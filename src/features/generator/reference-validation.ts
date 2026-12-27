import type {Cell,Config} from './generator';
import type {Reference} from './foreign-keys';
import type {Dependency} from './dependent-references';
export type ReferencePool={indices:number[];values:string[][]};
export function validateReferencePlan(c:Config,refs:Reference[],edges:Dependency[]){
 const names=new Set(refs.map(r=>r.column));
 if(names.size!==refs.length)throw Error('Overlapping reference mappings');
 for(const name of names)if(c.fields.filter(f=>f.name===name).length!==1)throw Error('Missing or duplicate reference field: '+name);
 const visiting=new Set<string>(),done=new Set<string>();
 for(const e of edges)if(!names.has(e.child)||!names.has(e.parent)||e.child===e.parent)throw Error('Invalid dependency mapping');
 function visit(n:string){if(visiting.has(n))throw Error('Circular reference dependency: '+n);if(done.has(n))return;visiting.add(n);for(const e of edges)if(e.child===n)visit(e.parent);visiting.delete(n);done.add(n);}
 for(const n of names)visit(n);
}
export function validatedRows(rows:Iterable<Cell[]>,pools:ReferencePool[]):Iterable<Cell[]>{
 const checks=pools.map(p=>({indices:p.indices,allowed:new Set(p.values.map(v=>JSON.stringify(v)))}));
 return (function*(){for(const row of rows){for(const p of checks){const tuple=p.indices.map(i=>row[i]);if(!p.allowed.has(JSON.stringify(tuple)))throw Error('Generated reference tuple failed integrity validation');}yield row;}})();
}
