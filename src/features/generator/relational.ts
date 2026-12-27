import {generate,sqlBatches,validate,type Config,type Cell} from './generator';
export type RelationPlan={parent:Config;parentKey:string;child:Config;foreignKey:string};
export function validateRelation(p:RelationPlan){
 validate(p.parent);validate(p.child);
 if((p.parent.schema??'').toLowerCase()!==(p.child.schema??'').toLowerCase())throw Error('Use the same schema for both tables.');
 if(p.parent.table.toLowerCase()===p.child.table.toLowerCase())throw Error('Parent and child must be different tables.');
 const key=p.parent.fields.find(f=>f.name===p.parentKey);
 if(!key||key.kind!=='sequence'||Number(key.rules?.nullPercent??0)!==0)throw Error('Parent key must be a non-null sequence.');
 if(p.child.fields.some(f=>f.name.toLowerCase()===p.foreignKey.toLowerCase()))throw Error('Foreign key must not duplicate a child column.');
 validate({...p.child,fields:[...p.child.fields,{name:p.foreignKey,kind:'sequence'}]});
}
export function* childRows(p:RelationPlan):Generator<Cell[]>{validateRelation(p);let state=(p.child.seed^0x9e3779b9)>>>0;for(const row of generate(p.child)){state=(Math.imul(state,1664525)+1013904223)>>>0;yield [...row,1+Math.floor(state/4294967296*p.parent.rows)];}}
export function* relationalBatches(p:RelationPlan):Generator<string>{validateRelation(p);yield* sqlBatches(p.parent);const c=p.child;const prefix=`INSERT INTO ${c.schema?'`'+c.schema+'`.':''}\`${c.table}\` (${[...c.fields.map(f=>f.name),p.foreignKey].map(n=>'`'+n+'`').join(', ')}) VALUES\n`;let batch:string[]=[];for(const row of childRows(p)){batch.push('('+row.map(v=>v===null?'NULL':typeof v==='number'?String(v):"'"+v.replace(/'/g,"''")+"'").join(', ')+')');if(batch.length===500){yield prefix+batch.join(',\n')+';\n';batch=[];}}if(batch.length)yield prefix+batch.join(',\n')+';\n';}
