import {columnTypes, type ModelTable, type ModelColumn} from './model-schema';
import {actions, validateForeignKey, type ForeignKey} from './model-relationships';
import type {Node,Edge} from '@xyflow/react';
type Row=(string|null)[];
export type Metadata={tables:Row[];columns:Row[];keys:Row[]};
export function importModel(schema:string,m:Metadata){
 const nodes:Node<ModelTable,'table'>[]=[],edges:Edge<ForeignKey>[]=[],warnings:string[]=[];
 const byName=new Map<string,Node<ModelTable,'table'>>();
 for(const [name,engine,comment] of m.tables){if(!name||!['InnoDB','MyISAM'].includes(engine??'')){warnings.push(`Skipped table ${name}: unsupported engine ${engine}.`);continue;}const n:Node<ModelTable,'table'>={id:crypto.randomUUID(),type:'table',position:{x:(nodes.length%4)*300,y:Math.floor(nodes.length/4)*400},data:{name,engine:engine as ModelTable['engine'],comment:comment??'',columns:[]}};nodes.push(n);byName.set(name,n);}
 const unsupported=new Set<string>();
 for(const [table,name,raw,definition,nullable,key,extra,def,comment] of m.columns){const n=byName.get(table??'');if(!n||!name)continue;const type=raw?.toUpperCase() as ModelColumn['type'];if(!columnTypes.includes(type)||/unsigned|zerofill/i.test(definition??'')||/generated|on update/i.test(extra??'')){unsupported.add(n.data.name);continue;}const length=['VARCHAR','CHAR','DECIMAL'].includes(type)?(/\(([^)]+)\)/.exec(definition??'')?.[1]??''):'';n.data.columns.push({id:crypto.randomUUID(),name,type,length,primary:key==='PRI',nullable:nullable==='YES',autoIncrement:extra?.includes('auto_increment')??false,defaultValue:def??'',comment:comment??''});}
 for(const name of unsupported){warnings.push(`Skipped table ${name}: unsupported column definition.`);byName.delete(name);}
 const kept=nodes.filter(n=>byName.has(n.data.name)&&n.data.columns.length);
 const groups=new Map<string,Row[]>();for(const r of m.keys){const k=JSON.stringify(r.slice(0,2));groups.set(k,[...(groups.get(k)??[]),r]);}
 for(const group of groups.values()){const [table,name,col,refSchema,refTable,refCol,del,upd]=group[0];const c=byName.get(table??''),p=byName.get(refTable??'');const child=c?.data.columns.find(x=>x.name===col),parent=p?.data.columns.find(x=>x.name===refCol);if(group.length!==1||refSchema!==schema||!c||!p||!child||!parent||!name||!actions.includes(del as ForeignKey['onDelete'])||!actions.includes(upd as ForeignKey['onUpdate'])){warnings.push(`Skipped foreign key ${name}: unsupported or missing reference.`);continue;}const data:ForeignKey={name,childColumn:child.id,parentColumn:parent.id,onDelete:del as ForeignKey['onDelete'],onUpdate:upd as ForeignKey['onUpdate']};const issue=validateForeignKey(data,c.data,p.data,edges.flatMap(e=>e.data?[e.data.name]:[]));if(issue){warnings.push(`Skipped foreign key ${name}: ${issue}`);continue;}edges.push({id:crypto.randomUUID(),source:c.id,target:p.id,type:'smoothstep',label:name,data});}
 return {nodes:kept,edges,warnings};
}
