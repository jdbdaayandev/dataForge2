import {columnTypes, validateTable, type ModelTable, type ModelColumn} from './model-schema';
import {actions, validateForeignKey, type ForeignKey} from './model-relationships';
import type {Node,Edge} from '@xyflow/react';
type Row=(string|null)[];
export type Metadata={tables:Row[];columns:Row[];keys:Row[];indexes?:Row[]};
export function importModel(schema:string,m:Metadata){
 const nodes:Node<ModelTable,'table'>[]=[],edges:Edge<ForeignKey>[]=[],warnings:string[]=[];
 const byName=new Map<string,Node<ModelTable,'table'>>();
 for(const [name,engine,comment] of m.tables){if(!name||!['InnoDB','MyISAM'].includes(engine??'')){warnings.push(`Skipped table ${name}: unsupported engine ${engine}.`);continue;}const n:Node<ModelTable,'table'>={id:crypto.randomUUID(),type:'table',position:{x:(nodes.length%4)*300,y:Math.floor(nodes.length/4)*400},data:{name,engine:engine as ModelTable['engine'],comment:comment??'',columns:[]}};nodes.push(n);byName.set(name,n);}
 const unsupported=new Set<string>();
 for(const [table,name,raw,definition,nullable,key,extra,def,comment] of m.columns){
  const n=byName.get(table??'');if(!n||!name)continue;
  const type=raw?.toUpperCase() as ModelColumn['type'];
  const unsigned=/\bunsigned\b/i.test(definition??'');
  const update=/on update current_timestamp(?:\([0-6]?\))?/i.test(extra??'');
  const remainder=(extra??'').replace(/on update current_timestamp(?:\([0-6]?\))?/ig,'').replace(/auto_increment/ig,'').replace(/DEFAULT_GENERATED/ig,'').trim();
  if(!columnTypes.includes(type)||/zerofill/i.test(definition??'')||remainder){unsupported.add(n.data.name);continue;}
  const length=['VARCHAR','CHAR','DECIMAL','DATETIME','TIMESTAMP','TIME'].includes(type)?(/\(([^)]+)\)/.exec(definition??'')?.[1]??''):'';
  let defaultValue=def??'';
  if(['DATETIME','TIMESTAMP'].includes(type)&&/^current_timestamp(?:\([0-6]?\))?$/i.test(defaultValue))defaultValue='CURRENT_TIMESTAMP';
  else if(def!==null&&(['VARCHAR','CHAR','DATE','DATETIME','TIMESTAMP','TIME'].includes(type))){warnings.push(`Review literal default for ${table}.${name}: server default quoting varies.`);}
  n.data.columns.push({id:crypto.randomUUID(),name,type,length,primary:key==='PRI',nullable:nullable==='YES',autoIncrement:/auto_increment/i.test(extra??''),defaultValue,comment:comment??'',unsigned,onUpdateCurrentTimestamp:update});
 }
 const indexGroups=new Map<string,Row[]>();
 for(const r of m.indexes??[]){const k=JSON.stringify(r.slice(0,2));indexGroups.set(k,[...(indexGroups.get(k)??[]),r]);}
 for(const group of indexGroups.values()){
  const [table,name,nonUnique]=group[0];const n=byName.get(table??'');if(!n||!name)continue;
  const ordered=[...group].sort((a,b)=>Number(a[4])-Number(b[4]));
  const cols=ordered.map(r=>n.data.columns.find(c=>c.name===r[3]));
  if(cols.some(c=>!c)||ordered.some((r,i)=>Number(r[4])!==i+1||r[5]!==null||r[6]!=='BTREE'||r[7]==='D'||r[2]!==nonUnique)||!['0','1'].includes(nonUnique??'')){
   warnings.push(`Skipped index ${table}.${name}: unsupported index definition.`);if(name==='PRIMARY')unsupported.add(n.data.name);continue;
  }
  const ids=cols.map(c=>c!.id);
  if(name==='PRIMARY'){
   const current=n.data.columns.filter(c=>c.primary).map(c=>c.id);
   if(JSON.stringify(current)!==JSON.stringify(ids)){unsupported.add(n.data.name);warnings.push(`Skipped table ${table}: primary key order differs from column order.`);}continue;
  }
  (n.data.indexes??=[]).push({id:crypto.randomUUID(),name,unique:nonUnique==='0',columns:ids});
 }
 if(!m.indexes)warnings.push('Index metadata unavailable; update the Rust backend before exporting this model.');
 for(const n of nodes){const issue=validateTable(n.data,[]);if(issue){unsupported.add(n.data.name);warnings.push(`${n.data.name}: ${issue}`);}}
 for(const name of unsupported){warnings.push(`Skipped table ${name}: unsupported column or key definition.`);byName.delete(name);}
 const kept=nodes.filter(n=>byName.has(n.data.name)&&n.data.columns.length);
 const groups=new Map<string,Row[]>();for(const r of m.keys){const k=JSON.stringify(r.slice(0,2));groups.set(k,[...(groups.get(k)??[]),r]);}
 for(const group of groups.values()){
  const [table,name,,refSchema,refTable,,del,upd]=group[0];const c=byName.get(table??''),p=byName.get(refTable??'');
  if(refSchema!==schema||!c||!p||!name||!actions.includes(del as ForeignKey['onDelete'])||!actions.includes(upd as ForeignKey['onUpdate'])||group.some(r=>r[3]!==refSchema||r[4]!==refTable||r[6]!==del||r[7]!==upd)){warnings.push(`Skipped foreign key ${name}: unsupported or missing reference.`);continue;}
  const pairs=group.map(r=>({childColumn:c.data.columns.find(x=>x.name===r[2])?.id??'',parentColumn:p.data.columns.find(x=>x.name===r[5])?.id??''}));
  const data:ForeignKey={name,...pairs[0],pairs,onDelete:del as ForeignKey['onDelete'],onUpdate:upd as ForeignKey['onUpdate']};
  const issue=validateForeignKey(data,c.data,p.data,edges.flatMap(e=>e.data?[e.data.name]:[]));if(issue){warnings.push(`Skipped foreign key ${name}: ${issue}`);continue;}
  edges.push({id:crypto.randomUUID(),source:c.id,target:p.id,type:'smoothstep',label:name,data});
 }
 if(kept.length)warnings.push('Review original schema before export: character sets, collations, checks, triggers and other unsupported properties are not reconstructed.');
 return {nodes:kept,edges,warnings};
}
