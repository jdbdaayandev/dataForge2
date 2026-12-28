/** Pure, bounded transformations. Numeric values remain decimal strings to avoid precision loss. */
export type TransferValue = string | null;
export type Transformation =
 | {kind:'trim'|'lowercase'|'uppercase'|'empty-to-null'|'integer'|'decimal'}
 | {kind:'default-null';value:string}
 | {kind:'replace';from:string;to:string};
export interface ColumnTransformation {column:string;steps:readonly Transformation[]}
const LIMIT=1024*1024;
function checked(v:unknown):string {if(typeof v!=='string'||v.length>LIMIT)throw Error('Invalid or oversized text value.');return v;}
export function compileTransformations(columns:readonly string[],rules:readonly ColumnTransformation[]): (row:readonly TransferValue[])=>TransferValue[] {
 if(!Array.isArray(columns)||!columns.length||columns.length>4096||columns.some(c=>typeof c!=='string'||!c.trim())||new Set(columns).size!==columns.length)throw Error('Invalid columns.');
 if(!Array.isArray(rules)||rules.length>columns.length)throw Error('Invalid transformation rules.');
 const width=columns.length, compiled=new Map<number,Transformation[]>();
 for(const rule of rules){const index=columns.indexOf(rule.column);if(index<0||compiled.has(index)||!Array.isArray(rule.steps)||rule.steps.length>32)throw Error('Invalid column transformation.');
 const steps=rule.steps.map((step:Transformation):Transformation=>{switch(step.kind){case 'trim':case 'lowercase':case 'uppercase':case 'empty-to-null':case 'integer':case 'decimal':return {kind:step.kind};case 'default-null':return {kind:step.kind,value:checked(step.value)};case 'replace':return {kind:step.kind,from:checked(step.from),to:checked(step.to)};default:throw Error('Unsupported transformation.');}});compiled.set(index,steps);}
 return row=>{if(!Array.isArray(row)||row.length!==width)throw Error('Unexpected row width.');return Array.from(row,(input,index)=>{let value:TransferValue=input===null?null:checked(input);for(const step of compiled.get(index)??[]){if(step.kind==='default-null'){if(value===null)value=step.value;continue;}if(value===null)continue;switch(step.kind){case 'trim':value=value.trim();break;case 'lowercase':value=value.toLowerCase();break;case 'uppercase':value=value.toUpperCase();break;case 'empty-to-null':if(value==='')value=null;break;case 'replace':if(value===step.from)value=step.to;break;case 'integer':if(!/^[+-]?\d+$/.test(value))throw Error('Invalid integer.');break;case 'decimal':if(!/^[+-]?\d+(?:\.\d+)?$/.test(value))throw Error('Invalid decimal.');break;}if(value!==null)checked(value);}return value;});};
}
