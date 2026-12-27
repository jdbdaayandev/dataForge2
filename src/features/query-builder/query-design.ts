export type Column = { name:string; type:string; primary:boolean };
export type Table = { name:string; columns:Column[] };
export type Metadata = { tables:(string|null)[][]; columns:(string|null)[][]; keys?:(string|null)[][] };
export function readTables(meta:Metadata):Table[]{
 const tables=new Map<string,Table>();
 for(const [name] of meta.tables) if(name) tables.set(name,{name,columns:[]});
 for(const [table,name,type,,,key] of meta.columns) if(table&&name) tables.get(table)?.columns.push({name,type:type??'',primary:key==='PRI'});
 return Array.from(tables.values());
}
export function quoteIdentifier(name:string):string{
 if(!name||name.includes('\0')) throw new Error('Invalid identifier');
 return '`'+name.replace(/`/g,'``')+'`';
}
export type JoinType = 'INNER'|'LEFT'|'RIGHT';
export type Join = {id:string; from:string; to:string; left:string; right:string; type:JoinType};
export function foreignJoins(meta:Metadata,schema:string):Join[]{
 const groups=new Map<string,(string|null)[][]>();
 for(const row of meta.keys??[]){const k=JSON.stringify(row.slice(0,2));groups.set(k,[...(groups.get(k)??[]),row]);}
 return [...groups.values()].flatMap(rows=>{const [from,name,left,db,to,right]=rows[0];return rows.length===1&&from&&name&&left&&db===schema&&to&&right&&from!==to?[{id:JSON.stringify([from,name]),from,to,left,right,type:'INNER' as const}]:[];});
}
export function selectSql(schema:string,tables:Table[],selected:Record<string,string[]>,joins:Join[]=[]):string{
 if(!schema||!tables.length)return '-- Add a table to begin';
 const byName=new Map(tables.map(t=>[t.name,t]));
 const q=quoteIdentifier, qualified=(t:string,c:string)=>q(t)+'.'+q(c);
 const valid=(t:string,c:string)=>byName.get(t)?.columns.some(x=>x.name===c);
 if(joins.some(j=>!valid(j.from,j.left)||!valid(j.to,j.right)||j.from===j.to||!['INNER','LEFT','RIGHT'].includes(j.type)))return '-- Invalid JOIN relationship';
 const seen=new Set([tables[0].name]);const remaining=[...joins];const clauses:string[]=[];
 while(remaining.length){const i=remaining.findIndex(j=>seen.has(j.from)!==seen.has(j.to));if(i<0)return '-- JOIN cycle or disconnected relationship';
 const [j]=remaining.splice(i,1);const forward=seen.has(j.from);const target=forward?j.to:j.from;
 const type=forward?j.type:j.type==='LEFT'?'RIGHT':j.type==='RIGHT'?'LEFT':'INNER';
 clauses.push(`${type} JOIN ${q(schema)}.${q(target)} ON ${qualified(j.from,j.left)} = ${qualified(j.to,j.right)}`);seen.add(target);}
 if(seen.size!==tables.length)return '-- Connect all tables with JOIN relationships';
 const columns=tables.flatMap(t=>t.columns.filter(c=>(selected[t.name]??[]).includes(c.name)).map(c=>tables.length===1?q(c.name):qualified(t.name,c.name)));
 if(!columns.length)return '-- Select at least one column';
 return 'SELECT\n  '+columns.join(',\n  ')+'\nFROM '+q(schema)+'.'+q(tables[0].name)+(clauses.length?'\n'+clauses.join('\n'):'')+';';
}
