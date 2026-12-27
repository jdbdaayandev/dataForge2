import {columnTypes,type ModelTable,type ModelColumn} from './model-schema';
import {actions,type ForeignKey} from './model-relationships';
export const MAX_MODEL_BYTES=16*1024*1024;
type SavedNode={id:string;type:'table';position:{x:number;y:number};data:ModelTable};
type SavedEdge={id:string;source:string;target:string;type:'smoothstep';label:string;data:ForeignKey};
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid model object.');return v as Record<string,unknown>;};
const str=(v:unknown,max=65535):string=>{if(typeof v!=='string'||v.length>max)throw new Error('Invalid model text.');return v;};
const id=(v:unknown)=>{const s=str(v,128);if(!s)throw new Error('Missing identifier.');return s;};
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw new Error('Invalid model flag.');return v;};
const num=(v:unknown):number=>{if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e7)throw new Error('Invalid canvas position.');return v;};
const arr=(v:unknown,max:number):unknown[]=>{if(!Array.isArray(v)||v.length>max)throw new Error('Invalid model collection or size limit exceeded.');return v;};
function choice<T extends string>(v:unknown,values:readonly T[]):T{if(typeof v!=='string'||!values.includes(v as T))throw new Error('Unsupported model value.');return v as T;}
export function parseModel(text:string){
 if(new TextEncoder().encode(text).length>MAX_MODEL_BYTES)throw new Error('Model exceeds 16 MiB.');
 const root=obj(JSON.parse(text));if(root.format!=='hexora-model'||root.version!==1)throw new Error('Unsupported Hexora model format or version.');
 const byId=new Map<string,SavedNode>();let count=0;
 const nodes=arr(root.nodes,500).map((value):SavedNode=>{const n=obj(value),d=obj(n.data),p=obj(n.position);const nodeId=id(n.id);if(byId.has(nodeId))throw new Error('Duplicate table ID.');const ids=new Set<string>();const columns=arr(d.columns,10000).map((value):ModelColumn=>{if(++count>10000)throw new Error('Too many columns.');const c=obj(value),columnId=id(c.id);if(ids.has(columnId))throw new Error('Duplicate column ID.');ids.add(columnId);return {id:columnId,name:str(c.name,64),type:choice(c.type,columnTypes),length:str(c.length,64),primary:bool(c.primary),nullable:bool(c.nullable),autoIncrement:bool(c.autoIncrement),defaultValue:str(c.defaultValue),comment:str(c.comment)};});const node:SavedNode={id:nodeId,type:'table',position:{x:num(p.x),y:num(p.y)},data:{name:str(d.name,64),engine:choice(d.engine,['InnoDB','MyISAM'] as const),comment:str(d.comment),columns}};byId.set(nodeId,node);return node;});
 const edgeIds=new Set<string>();const edges=arr(root.edges,5000).map((value):SavedEdge=>{const e=obj(value),d=obj(e.data),edgeId=id(e.id),source=id(e.source),target=id(e.target);if(edgeIds.has(edgeId))throw new Error('Duplicate relationship ID.');edgeIds.add(edgeId);const data:ForeignKey={name:str(d.name,64),childColumn:id(d.childColumn),parentColumn:id(d.parentColumn),onDelete:choice(d.onDelete,actions),onUpdate:choice(d.onUpdate,actions)};if(!byId.get(source)?.data.columns.some(c=>c.id===data.childColumn)||!byId.get(target)?.data.columns.some(c=>c.id===data.parentColumn))throw new Error('Relationship references missing columns.');return {id:edgeId,source,target,type:'smoothstep',label:data.name,data};});
 return {format:'hexora-model' as const,version:1 as const,nodes,edges,imported:bool(root.imported),warnings:arr(root.warnings,15000).map(w=>str(w))};
}
export function serializeModel(nodes:readonly {id:string;position:{x:number;y:number};data:ModelTable}[],edges:readonly {id:string;source:string;target:string;data?:ForeignKey}[],imported:boolean,warnings:string[]){return JSON.stringify(parseModel(JSON.stringify({format:'hexora-model',version:1,nodes:nodes.map(({id,position,data})=>({id,position,data})),edges:edges.map(({id,source,target,data})=>({id,source,target,data})),imported,warnings})),null,2);}
