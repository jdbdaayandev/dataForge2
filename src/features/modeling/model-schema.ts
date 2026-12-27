export const columnTypes = ['BIGINT','INT','SMALLINT','TINYINT','VARCHAR','CHAR','TEXT','LONGTEXT','DECIMAL','FLOAT','DOUBLE','DATE','DATETIME','TIMESTAMP','TIME','BLOB','BOOLEAN'] as const;
export type ModelColumn = {id:string; name:string; type:typeof columnTypes[number]; length:string; primary:boolean; nullable:boolean; autoIncrement:boolean; defaultValue:string; comment:string};
export type ModelTable = {name:string; columns:ModelColumn[]; engine:'InnoDB'|'MyISAM'; comment:string};
export function newColumn(name=''):ModelColumn{return {id:crypto.randomUUID(),name,type:'VARCHAR',length:'255',primary:false,nullable:true,autoIncrement:false,defaultValue:'',comment:''};}
export function newTable(name:string):ModelTable{return {name,engine:'InnoDB',comment:'',columns:[{...newColumn('id'),type:'BIGINT',length:'',primary:true,nullable:false,autoIncrement:true}]};}
export function validateTable(t:ModelTable,otherNames:string[]):string|null{
 const valid=(s:string)=>/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s);
 if(!valid(t.name))return 'Use a valid table identifier (letters, digits, underscore; maximum 64 characters).';
 if(otherNames.some(n=>n.toLowerCase()===t.name.toLowerCase()))return 'Table name already exists.';
 if(!t.columns.length)return 'Add at least one column.';
 const names=new Set<string>();let auto=0;
 for(const c of t.columns){if(!valid(c.name))return 'Invalid column name: '+c.name;if(names.has(c.name.toLowerCase()))return 'Duplicate column: '+c.name;names.add(c.name.toLowerCase());
 if(c.primary&&c.nullable)return 'Primary keys cannot be nullable.';
 if(c.autoIncrement){auto++;if(!c.primary||!['BIGINT','INT','SMALLINT','TINYINT'].includes(c.type)||c.defaultValue!=='')return 'AUTO_INCREMENT requires an integer primary key without a default.';if(t.columns.find(x=>x.primary)?.id!==c.id)return 'AUTO_INCREMENT must be the first primary key column.';}
 if(['VARCHAR','CHAR'].includes(c.type)&&(!/^\d+$/.test(c.length)||Number(c.length)<1||Number(c.length)>(c.type==='CHAR'?255:65535)))return 'Invalid character length: '+c.name;
 if(c.type==='DECIMAL'){const m=/^(\d+),(\d+)$/.exec(c.length);if(!m||+m[1]<1||+m[1]>65||+m[2]>30||+m[2]>+m[1])return 'DECIMAL requires precision,scale (e.g. 12,2).';}
 }return auto>1?'Only one AUTO_INCREMENT column is allowed.':null;
}
export function displayType(c:ModelColumn){return c.type+(['VARCHAR','CHAR','DECIMAL'].includes(c.type)?`(${c.length})`:'');}
