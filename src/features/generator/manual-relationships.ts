import type {Metadata} from './table-mapping';
import type {Reference} from './foreign-keys';
const safe=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const ints=new Set(['tinyint','smallint','mediumint','int','bigint']);
export function manualCandidates(meta:Metadata,table:string,schema:string):Reference[]{
 if(!safe.test(table)||!safe.test(schema))return [];
 const out:Reference[]=[];
 for(const [,column,type,definition,,key,extra] of meta.columns.filter(r=>r[0]===table)){
 if(!column||!safe.test(column)||!type||!ints.has(type)||key==='PRI'||key==='UNI'||/generated|auto_increment/i.test(extra??'')||meta.keys.some(r=>r[0]===table&&r[2]===column))continue;
 for(const [target] of meta.tables){if(!target||target===table||!safe.test(target))continue;
 const pk=meta.columns.filter(r=>r[0]===target&&r[5]==='PRI');if(pk.length!==1)continue;
 const [,id,t,d]=pk[0];if(!id||!safe.test(id)||t!==type||/unsigned/i.test(d??'')!==/unsigned/i.test(definition??''))continue;
 out.push({name:'manual_'+column,column,schema,table:target,key:id});
 }}return out;
}
