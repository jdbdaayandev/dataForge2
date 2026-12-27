export type Column = { name:string; type:string; primary:boolean };
export type Table = { name:string; columns:Column[] };
export type Metadata = { tables:(string|null)[][]; columns:(string|null)[][] };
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
export function selectSql(schema:string, tables:Table[], selected:Record<string,string[]>):string{
 if(!schema||!tables.length)return '-- Add a table to begin';
 if(tables.length!==1)return '-- Multiple tables selected. Configure JOIN relationships in the next phase.';
 const table=tables[0];
 const columns=table.columns.filter(c=>(selected[table.name]??[]).includes(c.name));
 if(!columns.length)return '-- Select at least one column';
 return 'SELECT\n  '+columns.map(c=>quoteIdentifier(c.name)).join(',\n  ')+'\nFROM '+quoteIdentifier(schema)+'.'+quoteIdentifier(table.name)+';';
}
