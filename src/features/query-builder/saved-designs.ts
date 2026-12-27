import type {Join} from './query-design';
import {operators,type Filter} from './query-filters';
import {aggregates,type Options} from './query-options';
export type SavedDesign={id:string;name:string;source:string;schema:string;nodes:{id:string;position:{x:number;y:number}}[];selected:Record<string,string[]>;joins:Join[];filters:Filter[];options:Options};
const key='hexora.visual-query.designs.v1';
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const str=(v:unknown):v is string=>typeof v==='string';
export function isDesign(v:unknown):v is SavedDesign{
 if(!obj(v)||![v.id,v.name,v.source,v.schema].every(str)||!Array.isArray(v.nodes)||v.nodes.length>20||!obj(v.selected)||!Array.isArray(v.joins)||!Array.isArray(v.filters)||v.filters.length>50||!obj(v.options))return false;
 const o=v.options;
 return v.nodes.every(n=>obj(n)&&str(n.id)&&obj(n.position)&&Number.isFinite(n.position.x)&&Number.isFinite(n.position.y))&&new Set(v.nodes.map(n=>n.id)).size===v.nodes.length&&Object.values(v.selected).every(a=>Array.isArray(a)&&a.every(str))&&v.joins.every(j=>obj(j)&&[j.id,j.from,j.to,j.left,j.right].every(str)&&['INNER','LEFT','RIGHT'].includes(String(j.type)))&&v.filters.every(f=>obj(f)&&[f.id,f.table,f.column,f.value,f.second].every(str)&&operators.some(x=>x===f.operator)&&['AND','OR'].includes(String(f.connector))&&['text','number'].includes(String(f.kind)))&&typeof o.distinct==='boolean'&&str(o.limit)&&str(o.offset)&&obj(o.fields)&&Object.values(o.fields).every(f=>obj(f)&&aggregates.some(x=>x===f.aggregate)&&str(f.alias)&&typeof f.group==='boolean'&&['','ASC','DESC'].includes(String(f.sort))&&str(f.having));
}
export function readDesigns(storage:Pick<Storage,'getItem'>=localStorage):SavedDesign[]{const raw=storage.getItem(key);if(!raw)return [];const data:unknown=JSON.parse(raw);if(!Array.isArray(data)||!data.every(isDesign))throw new Error('Saved designs are invalid. Existing storage was preserved.');return data;}
export function writeDesigns(items:SavedDesign[],storage:Pick<Storage,'setItem'>=localStorage){if(items.length>100||!items.every(isDesign))throw new Error('Invalid design or 100-design limit reached.');storage.setItem(key,JSON.stringify(items));}
