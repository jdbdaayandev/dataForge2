import {compileMasking,type MaskValue,type MaskRule} from './masking-engine';
import {compileSyntheticReplacement,type SyntheticRule} from './synthetic-engine';
import {compilePseudonymization,type PseudonymRule} from './pseudonym-engine';
import {compileRelationshipPlan,type RelationshipTable} from './relationship-engine';
import {validateAnonymizationProfile} from './anonymization-profiles';

type Transform = (row:readonly MaskValue[])=>MaskValue[]|Promise<MaskValue[]>;
/** Compile once for preview and execution. */
export async function compileAnonymization(profile:unknown,tables:readonly RelationshipTable[],secret:Uint8Array){
 if(!tables.length||tables.length>1000)throw Error('Invalid table limits.');
 const p=validateAnonymizationProfile(profile),schemas=new Map<string,RelationshipTable>(),names=new Set<string>();
 for(const t of tables){if(typeof t.id!=='string'||!t.id.trim()||names.has(t.id.toLowerCase())||!t.columns.length||t.columns.length>4096)throw Error('Invalid table metadata.');names.add(t.id.toLowerCase());const cols=new Set<string>();for(const c of t.columns){if(typeof c.name!=='string'||!c.name.trim()||cols.has(c.name.toLowerCase())||typeof c.nullable!=='boolean'||typeof c.protected!=='boolean'||!Number.isSafeInteger(c.maxCharacters)||c.maxCharacters<0)throw Error('Invalid column metadata.');cols.add(c.name.toLowerCase());}schemas.set(t.id,{id:t.id,columns:t.columns.map(c=>({...c}))});}
 const refKey=(r:{table:string;column:string})=>JSON.stringify([r.table,r.column]);
 const check=(r:{table:string;column:string})=>{if(!schemas.get(r.table)?.columns.some(c=>c.name===r.column))throw Error('Unknown column reference.');};
 const linked=new Set<string>();for(const l of p.relationships){check(l.parent);check(l.child);linked.add(refKey(l.parent));linked.add(refKey(l.child));}
 for(const r of p.rules){check(r);if(r.kind!=='relationship'&&linked.has(refKey(r)))throw Error('Linked columns require relationship rules.');}
 const selected=p.rules.filter(r=>r.kind==='relationship');
 const relationship=selected.length?await compileRelationshipPlan([...schemas.values()],p.relationships,selected,secret):null;
 const transforms=new Map<string,Transform[]>();
 for(const t of schemas.values()){
 const mask:MaskRule[]=[],synthetic:SyntheticRule[]=[],pseudo:PseudonymRule[]=[],steps:Transform[]=[];
 for(const r of p.rules.filter(r=>r.table===t.id)){switch(r.kind){case 'redact':case 'null':mask.push({column:r.column,strategy:{kind:r.kind}});break;case 'partial':mask.push({column:r.column,strategy:{kind:'partial',keepLast:r.keepLast}});break;case 'synthetic':synthetic.push({column:r.column,kind:r.replacement});break;case 'pseudonym':pseudo.push({column:r.column,scope:r.scope,kind:r.format});break;}}
 if(mask.length)steps.push(compileMasking(t.columns,mask));if(synthetic.length)steps.push(compileSyntheticReplacement(t.columns,synthetic));if(pseudo.length)steps.push(await compilePseudonymization(t.columns,pseudo,secret));if(relationship?.affectedTables.includes(t.id))steps.push(row=>relationship.transform(t.id,row));if(steps.length)transforms.set(t.id,steps);
 }
 return {affectedTables:Object.freeze([...transforms.keys()]),async transform(table:string,row:readonly MaskValue[]){
 const schema=schemas.get(table)?.columns,steps=transforms.get(table);if(!schema||!steps)throw Error('Unknown affected table.');
if(!Array.isArray(row)||row.length!==schema.length)throw Error();let size=0;for(let i=0;i<row.length;i++){const v=row[i];if(v===null){if(!schema[i].nullable)throw Error();}else{if(typeof v!=='string'||v.length>1048576)throw Error();size+=v.length*2;if(size>4194304||Array.from(v).length>schema[i].maxCharacters)throw Error();}}
 let output:readonly MaskValue[]=Array.from(row);for(const step of steps)output=await step(output);return Array.from(output);}};
}
