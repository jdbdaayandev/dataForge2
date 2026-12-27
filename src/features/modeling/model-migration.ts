import {generateModelSql,columnDefinition} from './model-sql';
import {compareModel} from './model-sync';
import type {Metadata} from './model-reverse';
type Tables=Parameters<typeof generateModelSql>[0];
type Relations=Parameters<typeof generateModelSql>[1];
const q=(s:string)=>'`'+s.replace(/`/g,'``')+'`';
export function planMigration(tables:Tables,relations:Relations,metadata:Metadata,schema:string){
 if(!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(schema))throw new Error('Invalid target schema.');
 generateModelSql(tables,relations,{database:schema});
 const report=compareModel(tables,relations,metadata,schema);
 const statements:string[]=[],manual:string[]=[];
 const missing=tables.filter(t=>!metadata.tables.some(r=>r[0]?.toLowerCase()===t.data.name.toLowerCase()));
 const qualified=(name:string)=>q(schema)+'.'+q(name);
 if(missing.length)statements.push(generateModelSql(missing,[],{database:schema}).trim());
 for(const t of tables){
  if(missing.includes(t))continue;
  const name=t.data.name;
  if(!metadata.tables.some(r=>r[0]===name))continue;
  const actual=metadata.columns.filter(r=>r[0]===name);
  const added=new Set<string>();
  for(const c of t.data.columns){
   if(actual.some(r=>r[1]?.toLowerCase()===c.name.toLowerCase()))continue;
   if(!c.nullable||c.primary||c.autoIncrement){manual.push(`Manual review: adding ${name}.${c.name} requires key or existing-row validation.`);continue;}
   statements.push(`ALTER TABLE ${qualified(name)} ADD COLUMN ${columnDefinition(c)};`);added.add(c.name);
  }
  if(!metadata.indexes)continue;
  for(const i of t.data.indexes??[]){
   if(metadata.indexes.some(r=>r[0]===name&&r[1]?.toLowerCase()===i.name.toLowerCase()))continue;
   const cols=i.columns.map(id=>t.data.columns.find(c=>c.id===id)!);
   if(i.unique||cols.some(c=>!added.has(c.name)&&(!actual.some(r=>r[1]===c.name)||report.lines.includes(`Review column definition: ${name}.${c.name}`)))){manual.push(`Manual review: index ${name}.${i.name} requires data or column validation.`);continue;}
   statements.push(`ALTER TABLE ${qualified(name)} ADD INDEX ${q(i.name)} (${cols.map(c=>q(c.name)).join(', ')});`);
  }
 }
 // Only emit foreign keys between newly created tables; existing rows and keys need server checks.
 const newIds=new Set(missing.map(t=>t.id));
 const newRelations=relations.filter(r=>newIds.has(r.source)&&newIds.has(r.target));
 if(newRelations.length){const ddl=generateModelSql(missing,newRelations,{database:schema});const offset=ddl.indexOf('\n\nALTER TABLE ');if(offset>=0)statements.push(ddl.slice(offset).trim());}
 for(const r of relations.filter(r=>!newRelations.includes(r))){const child=tables.find(t=>t.id===r.source)!;if(missing.includes(child)||report.lines.includes(`Missing foreign key: ${child.data.name}.${r.data!.name}`))manual.push(`Manual review: foreign key ${r.data!.name} requires target key and data validation.`);}
 const warnings=[...report.lines,...manual];
 const sql=statements.length?['-- Hexora additive migration draft. Review before execution. DDL may implicitly commit.','-- No DROP or MODIFY operations generated. This is not a complete synchronization.',...warnings.map(w=>'-- '+w.replace(/[\r\n\x00-\x1f]/g,' ')),'',...statements].join('\n\n')+'\n':'';
 return {sql,warnings,statementGroups:statements.length, statements:statements.flatMap(group=>group.split(/\n\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith("--")))};
}
