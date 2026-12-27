import { generate, validate, type Config, type Cell } from './generator';
import { childRows, validateRelation, type RelationPlan } from './relational';
export type Chunk = {sql:string; rows:number};
const literal = (v:Cell) => v===null?'NULL':typeof v==='number'?String(v):`'${v.replace(/'/g,"''")}'`;
function* chunks(c:Config, names:string[], rows:Iterable<Cell[]>):Generator<Chunk>{
 const prefix=`INSERT INTO ${c.schema?'`'+c.schema+'`.':''}\`${c.table}\` (${names.map(n=>'`'+n+'`').join(', ')}) VALUES\n`;
 let batch:string[]=[], size=0;
 for(const row of rows){const line='('+row.map(literal).join(', ')+')';
  if(batch.length&&(batch.length>=500||size+line.length>262144)){yield {sql:prefix+batch.join(',\n')+';\n',rows:batch.length};batch=[];size=0;}
  batch.push(line);size+=line.length+2;
 }
 if(batch.length)yield {sql:prefix+batch.join(',\n')+';\n',rows:batch.length};
}
export function* streamChunks(c:Config,p?:RelationPlan,rows:Iterable<Cell[]>=generate(c)):Generator<Chunk>{
 if(p){validateRelation(p);yield* chunks(p.parent,p.parent.fields.map(f=>f.name),generate(p.parent));yield* chunks(p.child,[...p.child.fields.map(f=>f.name),p.foreignKey],childRows(p));}
 else {validate(c);yield* chunks(c,c.fields.map(f=>f.name),rows);}
}
export async function writeAll(write:(data:Uint8Array)=>Promise<number>,data:Uint8Array){
 let offset=0;while(offset<data.length){const n=await write(data.subarray(offset));if(!Number.isInteger(n)||n<=0||n>data.length-offset)throw Error('Incomplete file write.');offset+=n;}
}
