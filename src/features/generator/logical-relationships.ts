import type {Metadata} from './table-mapping';
import type {Reference} from './foreign-keys';
const safe=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const ints=new Set(['tinyint','smallint','mediumint','int','bigint']);
function stem(s:string){return s.toLowerCase().replace(/^(lib|tbl|ref|lookup|mst)_/,'').replace(/ies$/,'y').replace(/s$/,'');}
export function suggestRelationships(meta:Metadata,table:string,schema:string):Reference[]{
 if(!safe.test(schema)||!safe.test(table))return [];
 const result:Reference[]=[];
 for(const [,column,type,definition,,key,extra] of meta.columns.filter(r=>r[0]===table)){
  if(!column||!safe.test(column)||!type||!ints.has(type)||key==='PRI'||key==='UNI'||/generated|auto_increment/i.test(extra??'')||meta.keys.some(r=>r[0]===table&&r[2]===column))continue;
  const match=/^(.+)_id$/i.exec(column);if(!match)continue;
  for(const [target] of meta.tables){if(!target||target===table||!safe.test(target)||stem(target)!==stem(match[1]))continue;
   const primary=meta.columns.filter(r=>r[0]===target&&r[5]==='PRI');if(primary.length!==1)continue;
   const [,id,t,d]=primary[0];if(!id||!safe.test(id)||t!==type||/unsigned/i.test(d??'')!==/unsigned/i.test(definition??''))continue;
   result.push({name:`logical_${column}`,column,schema,table:target,key:id});
  }
 }
 return result;
}
export function withLogicalReferences(meta:Metadata,table:string,refs:Reference[]):Metadata{
 return {...meta,keys:[...meta.keys,...refs.map(r=>[table,r.name,r.column,r.schema,r.table,r.key,null,null])]};
}
