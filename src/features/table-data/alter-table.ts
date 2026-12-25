import {createTableSql} from './create-table';
import type {Column} from './TableDesigner';
import type {QueryResult} from '../query/query.service';
export function metadataValue(r:QueryResult,row:QueryResult['rows'][number],name:string):string|null {
 const c=row[r.columns.findIndex(x=>x.name.toLowerCase()===name.toLowerCase())];
 if(!c)throw new Error('Missing metadata: '+name);
 if(c.kind==='null')return null;
 if(c.kind==='text')return c.value;
 if(!/^(?:[a-f0-9]{2})*$/i.test(c.value))throw new Error('Invalid metadata encoding');
 return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Uint8Array.from(c.value.match(/../g)??[],x=>parseInt(x,16)));
}
const q=(s:string)=>{if(!s.trim()||Array.from(s).length>64||/[\x00-\x1f\x7f.;/\\]/.test(s))throw new Error('Invalid identifier: '+s);return '`'+s.replace(/`/g,'``')+'`';};
export function alterTableSql(schema:string,table:string,initial:Column[],draft:Column[],fields:QueryResult,indexes:QueryResult):string {
 if(fields.truncated||indexes.truncated||!initial.length)throw new Error('Incomplete metadata.');
 if(!draft.length)throw new Error('Keep at least one field.');
 const names=new Set<string>();for(const c of draft){q(c.name);if(names.has(c.name.toLowerCase()))throw new Error('Duplicate field: '+c.name);names.add(c.name.toLowerCase());}
 if(draft.some(c=>c.checkExpression?.trim()))throw Error("CHECK editing for existing tables is not supported yet.");
 const old=new Map(initial.map(c=>[c.id,c]));
 const indexed=new Set(indexes.rows.map(r=>metadataValue(indexes,r,'Column_name')));
 const pk=indexes.rows.filter(r=>metadataValue(indexes,r,'Key_name')==='PRIMARY').sort((a,b)=>Number(metadataValue(indexes,a,'Seq_in_index'))-Number(metadataValue(indexes,b,'Seq_in_index'))).map(r=>metadataValue(indexes,r,'Column_name'));
 const nextPk=draft.filter(c=>c.primary).map(c=>old.get(c.id)?.name??c.name);
 if(pk.length!==nextPk.length||pk.some(x=>x===null||!nextPk.includes(x)))throw new Error('Changing existing primary keys is reserved for Index Management.');
 const clauses:string[]=[];
 for(const c of initial)if(!draft.some(d=>d.id===c.id)){if(indexed.has(c.name))throw new Error('Remove indexes before dropping '+c.name);clauses.push('DROP COLUMN '+q(c.name));}
 const order=initial.filter(c=>draft.some(d=>d.id===c.id)).map(c=>c.id);
 for(let i=0;i<draft.length;i++){
  const c=draft[i],prev=old.get(c.id);const pos=i===0?' FIRST':' AFTER '+q(draft[i-1].name);const at=order.indexOf(c.id);const moved=at!==i;
  if(prev&&!!prev.unique!==!!c.unique)throw new Error('Modify existing unique indexes in Index Management.');
  if(prev&&prev.name!==c.name&&initial.some(x=>x.id!==c.id&&x.name.toLowerCase()===c.name.toLowerCase()))throw new Error('Rename to an unused name first.');
  if(prev&&JSON.stringify(prev)===JSON.stringify(c)&&!moved)continue;
  let collation='';
  if(prev){const row=fields.rows[prev.id];const extra=metadataValue(fields,row,'Extra')??'';
   if(extra.replace(/auto_increment|DEFAULT_GENERATED|on update current_timestamp(?:\(\d*\))?/gi,'').trim()||/^(enum|set)\b/i.test(prev.original)||/DEFAULT_GENERATED/i.test(extra)&&prev.defaultKind!=='timestamp')throw new Error('Advanced existing definition cannot safely be rewritten: '+prev.name);
   if(indexed.has(prev.name)&&prev.name!==c.name)throw new Error('Indexed column rename is reserved for Index Management.');
   const coll=metadataValue(fields,row,'Collation');if(coll&&/^(CHAR|VARCHAR|.*TEXT|ENUM|SET)$/.test(c.type)){if(!/^[a-z0-9_]+$/i.test(coll))throw new Error('Invalid collation metadata');collation=' COLLATE '+coll;}
  }
  // Reuse the validated CREATE column generator; do not execute its table-level clauses.
  const single=createTableSql(schema,table,[{...c,primary:!!c.primary,unique:!!c.unique}]);
  let def=single.split('\n')[1].trim().replace(/,$/,'');
  if(collation)def=def.replace(/ (NOT NULL|NULL)(?= |$)/,collation+' $1');
  clauses.push((prev?'CHANGE COLUMN '+q(prev.name)+' ':'ADD COLUMN ')+def+pos);
  if(!prev&&c.unique)clauses.push('ADD UNIQUE ('+q(c.name)+')');
  if(at>=0)order.splice(at,1);order.splice(i,0,c.id);
 }
 return clauses.length?'ALTER TABLE '+q(schema)+'.'+q(table)+'\n  '+clauses.join(',\n  '):'';
}
