export const columnTypes = ['BIGINT','INT','SMALLINT','TINYINT','VARCHAR','CHAR','TEXT','LONGTEXT','DECIMAL','FLOAT','DOUBLE','DATE','DATETIME','TIMESTAMP','TIME','BLOB','BOOLEAN'] as const;
export type ModelColumn = {id:string; name:string; type:typeof columnTypes[number]; length:string; primary:boolean; nullable:boolean; autoIncrement:boolean; defaultValue:string; comment:string; unsigned?:boolean; onUpdateCurrentTimestamp?:boolean};
export type ModelIndex = {id:string; name:string; unique:boolean; columns:string[]};
export type ModelTable = {name:string; columns:ModelColumn[]; indexes?:ModelIndex[]; engine:'InnoDB'|'MyISAM'; comment:string};
export const unsignedTypes:readonly ModelColumn["type"][]=["BIGINT","INT","SMALLINT","TINYINT","DECIMAL","FLOAT","DOUBLE"];
export const temporalTypes:readonly ModelColumn["type"][]=["DATETIME","TIMESTAMP","TIME"];
export function newColumn(name=''):ModelColumn{return {id:crypto.randomUUID(),name,type:'VARCHAR',length:'255',primary:false,nullable:true,autoIncrement:false,defaultValue:'',comment:''};}
export function newTable(name:string):ModelTable{return {name,engine:'InnoDB',comment:'',columns:[{...newColumn('id'),type:'BIGINT',length:'',primary:true,nullable:false,autoIncrement:true}]};}
export function validateTable(t:ModelTable,otherNames:string[]):string|null{
 const valid=(s:string)=>/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s);
 if(!valid(t.name))return 'Use a valid table identifier (letters, digits, underscore; maximum 64 characters).';
 if(otherNames.some(n=>n.toLowerCase()===t.name.toLowerCase()))return 'Table name already exists.';
 if(!t.columns.length)return 'Add at least one column.';
 const names=new Set<string>();let auto=0;
 for(const c of t.columns){if(!valid(c.name))return 'Invalid column name: '+c.name;if(names.has(c.name.toLowerCase()))return 'Duplicate column: '+c.name;names.add(c.name.toLowerCase());
 if(c.unsigned&&!unsignedTypes.includes(c.type))return 'UNSIGNED requires a numeric column.';
 if(c.unsigned&&/^\s*-/.test(c.defaultValue))return 'UNSIGNED cannot have a negative default.';
 if(c.onUpdateCurrentTimestamp&&!['DATETIME','TIMESTAMP'].includes(c.type))return 'ON UPDATE requires DATETIME or TIMESTAMP.';
 if(temporalTypes.includes(c.type)&&c.length!==''&&!/^[0-6]$/.test(c.length))return 'Fractional precision must be 0–6.';
 if(c.primary&&c.nullable)return 'Primary keys cannot be nullable.';
 if(c.autoIncrement){auto++;if(!c.primary||!['BIGINT','INT','SMALLINT','TINYINT'].includes(c.type)||c.defaultValue!=='')return 'AUTO_INCREMENT requires an integer primary key without a default.';if(t.columns.find(x=>x.primary)?.id!==c.id)return 'AUTO_INCREMENT must be the first primary key column.';}
 if(['VARCHAR','CHAR'].includes(c.type)&&(!/^\d+$/.test(c.length)||Number(c.length)<1||Number(c.length)>(c.type==='CHAR'?255:65535)))return 'Invalid character length: '+c.name;
 if(c.type==='DECIMAL'){const m=/^(\d+),(\d+)$/.exec(c.length);if(!m||+m[1]<1||+m[1]>65||+m[2]>30||+m[2]>+m[1])return 'DECIMAL requires precision,scale (e.g. 12,2).';}
 }
 const indexNames=new Set<string>(),indexIds=new Set<string>();
 for(const index of t.indexes??[]){
 if(!valid(index.name)||index.name.toUpperCase()==='PRIMARY')return 'Invalid index name: '+index.name;
 if(indexNames.has(index.name.toLowerCase())||indexIds.has(index.id))return 'Duplicate index: '+index.name;
 indexNames.add(index.name.toLowerCase());indexIds.add(index.id);
 if(!index.columns.length||new Set(index.columns).size!==index.columns.length)return 'Select distinct columns for index '+index.name;
 for(const id of index.columns){const c=t.columns.find(c=>c.id===id);if(!c)return 'Index references a missing column: '+index.name;if(['TEXT','LONGTEXT','BLOB'].includes(c.type))return 'Index requires an unsupported prefix length: '+c.name;}
 }
 return auto>1?'Only one AUTO_INCREMENT column is allowed.':null;
}
export function displayType(c:ModelColumn){return c.type+(['VARCHAR','CHAR','DECIMAL'].includes(c.type)||(temporalTypes.includes(c.type)&&c.length!==''&&c.length!=='0')?`(${c.length})`:'')+(c.unsigned?' UNSIGNED':'');}
