import {columnTypes,displayType,validateTable,type ModelTable,type ModelColumn} from './model-schema';
import {foreignKeyPairs,validateForeignKey,type ForeignKey} from './model-relationships';
type Table = {id:string;data:ModelTable};
type Relation = {source:string;target:string;data?:ForeignKey};
const ident=(s:string)=>'`'+s.replace(/`/g,'``')+'`';
function literal(s:string){
 if(/[\\\x00-\x1f\x7f]/.test(s))throw new Error('Backslashes and control characters are not supported in SQL literals.');
 return "'"+s.replace(/'/g,"''")+"'";
}
function defaultSql(c:ModelColumn){
 const v=c.defaultValue;
 if(v==='')return '';
 if(['TEXT','LONGTEXT','BLOB'].includes(c.type))throw new Error(`${c.name}: defaults for large object columns are not supported.`);
 if(v==='NULL'){if(!c.nullable)throw new Error(`${c.name}: NULL default requires a nullable column.`);return ' DEFAULT NULL';}
 if(['TIMESTAMP','DATETIME'].includes(c.type)&&v.toUpperCase()==='CURRENT_TIMESTAMP')return ' DEFAULT CURRENT_TIMESTAMP'+(c.length&&c.length!=='0'?`(${c.length})`:'');
 if(['BIGINT','INT','SMALLINT','TINYINT','BOOLEAN','DECIMAL','FLOAT','DOUBLE'].includes(c.type)){
  const integer=['BIGINT','INT','SMALLINT','TINYINT','BOOLEAN'].includes(c.type);
  if(!(integer?/^[+-]?\d+$/:/^[+-]?\d+(?:\.\d+)?$/).test(v))throw new Error(`${c.name}: use a numeric default.`);
  return ' DEFAULT '+v;
 }
 return ' DEFAULT '+literal(v);
}
export function columnDefinition(c:ModelColumn){
 return ident(c.name)+' '+displayType(c)+(c.nullable?' NULL':' NOT NULL')+defaultSql(c)+(c.onUpdateCurrentTimestamp?' ON UPDATE CURRENT_TIMESTAMP'+(c.length&&c.length!=='0'?`(${c.length})`:''):'')+(c.autoIncrement?' AUTO_INCREMENT':'')+(c.comment?' COMMENT '+literal(c.comment):'');
}
export type ForwardOptions = { database?: string; includeForeignKeys?: boolean };
export function generateModelSql(tables:Table[],relations:Relation[],options:ForwardOptions={}):string{
 const database=options.database??'';
 if(database&&!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(database))throw new Error('Invalid target database identifier.');
 const qualified=(name:string)=>(database?ident(database)+'.':'')+ident(name);
 if(!tables.length)throw new Error('Add at least one table.');
 const byId=new Map(tables.map(t=>[t.id,t.data]));
 if(byId.size!==tables.length)throw new Error('Duplicate table IDs.');
 const statements:string[]=[];
 for(const t of tables){
  const issue=validateTable(t.data,tables.filter(x=>x!==t).map(x=>x.data.name));if(issue)throw new Error(`${t.data.name}: ${issue}`);
  if(!['InnoDB','MyISAM'].includes(t.data.engine))throw new Error('Unsupported engine.');
  if(new Set(t.data.columns.map(c=>c.id)).size!==t.data.columns.length)throw new Error('Duplicate column IDs.');
  const lines=t.data.columns.map(c=>{
   if(!columnTypes.includes(c.type))throw new Error('Unsupported column type.');
   return '  '+columnDefinition(c);
  });
  const pk=t.data.columns.filter(c=>c.primary);if(pk.length)lines.push('  PRIMARY KEY ('+pk.map(c=>ident(c.name)).join(', ')+')');
  for(const index of t.data.indexes??[])lines.push('  '+(index.unique?'UNIQUE KEY ':'KEY ')+ident(index.name)+' ('+index.columns.map(id=>ident(t.data.columns.find(c=>c.id===id)!.name)).join(', ')+')');
  statements.push('CREATE TABLE '+qualified(t.data.name)+' (\n'+lines.join(',\n')+'\n) ENGINE='+t.data.engine+(t.data.comment?' COMMENT='+literal(t.data.comment):'')+';');
 }
 const names:string[]=[];
 for(const r of options.includeForeignKeys===false?[]:relations){const c=byId.get(r.source),p=byId.get(r.target),f=r.data;if(!c||!p||!f)throw new Error('Incomplete relationship.');const issue=validateForeignKey(f,c,p,names);if(issue)throw new Error(`${f.name}: ${issue}`);names.push(f.name);
  statements.push(`ALTER TABLE ${qualified(c.name)} ADD CONSTRAINT ${ident(f.name)} FOREIGN KEY (${foreignKeyPairs(f).map(pair=>ident(c.columns.find(x=>x.id===pair.childColumn)!.name)).join(', ')}) REFERENCES ${qualified(p.name)} (${foreignKeyPairs(f).map(pair=>ident(p.columns.find(x=>x.id===pair.parentColumn)!.name)).join(', ')}) ON DELETE ${f.onDelete} ON UPDATE ${f.onUpdate};`);
 }
 return '-- Hexora model draft. Review server compatibility and target database before execution.\n\n'+statements.join('\n\n')+'\n';
}
