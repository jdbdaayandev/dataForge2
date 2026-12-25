import {expression} from './advanced-constraints';
export type CreateColumn = {name:string;type:string;length:string;nullable:boolean;primary?:boolean;unique?:boolean;unsigned?:boolean;autoIncrement?:boolean;defaultKind?:string;defaultValue?:string;comment?:string;onUpdate?:boolean;zerofill?:boolean;generatedKind?:string;generatedExpression?:string;checkExpression?:string};
const integers=['TINYINT','SMALLINT','MEDIUMINT','INT','BIGINT'];
const numeric=[...integers,'DECIMAL','FLOAT','DOUBLE'];
const plain=new Set([...numeric,'TINYTEXT','TEXT','MEDIUMTEXT','LONGTEXT','TINYBLOB','BLOB','MEDIUMBLOB','LONGBLOB','DATE','TIME','DATETIME','TIMESTAMP','YEAR','JSON']);
function identifier(name:string,label='Identifier'){
 if(typeof name!=='string'||!name.trim())throw new Error(label+' is required.');
 if(name!==name.trim())throw new Error(label+' has leading or trailing spaces.');
 if(Array.from(name).length>64)throw new Error(label+' exceeds 64 characters.');
 if(/[\x00-\x1f\x7f.;/\\]/.test(name))throw new Error(label+' contains an unsupported character: '+JSON.stringify(name));
 return '`'+name.replace(/`/g,'``')+'`';
}
// Reject backslashes and control characters to remain safe under either SQL escaping mode.
function literal(value:string){if(/[\\\x00-\x1f\x7f]/.test(value))throw new Error('Backslashes and control characters are not supported in literals.');return "'"+value.replace(/'/g,"''")+"'";}
export function createTableSql(schema:string,name:string,columns:CreateColumn[]){
 const schemaId=identifier(schema,'Database name');
 const tableId=identifier(name,'Table name');
 if(!columns.length)throw new Error('Add at least one field.');
 const seen=new Set<string>();const pk=columns.filter(c=>c.primary);const autos=columns.filter(c=>c.autoIncrement);if(autos.length>1)throw new Error('Only one AUTO_INCREMENT field is allowed.');
 const definitions=columns.map((c,i)=>{const id=identifier(c.name,`Field ${i+1} name`);const key=c.name.toLowerCase();if(seen.has(key))throw new Error('Duplicate field: '+c.name);seen.add(key);const t=c.type,l=c.length.trim();let suffix='';
 if(['CHAR','VARCHAR','BINARY','VARBINARY','BIT'].includes(t)){const max=t==='BIT'?64:['CHAR','BINARY'].includes(t)?255:65535;if(!/^\d{1,5}$/.test(l)||Number(l)<1||Number(l)>max)throw new Error('Invalid length for '+c.name);suffix=`(${Number(l)})`;}
 else if(t==='DECIMAL'){if(!/^\d{1,2}(,\s*\d{1,2})?$/.test(l))throw new Error('Use precision,scale for '+c.name);const [p,s=0]=l.split(',').map(Number);if(p<1||p>65||s>30||s>p)throw new Error('Invalid decimal precision or scale.');suffix=`(${p},${s})`;}
 else if(t==='ENUM'||t==='SET'){let values:unknown;try{values=JSON.parse(l);}catch{throw new Error('Enter values as a JSON array of strings for '+c.name);}if(!Array.isArray(values)||!values.length||values.some(v=>typeof v!=='string')||new Set(values).size!==values.length||(t==='SET'&&values.length>64))throw new Error('Invalid ENUM/SET values.');suffix='('+values.map(v=>literal(v)).join(', ')+')';}
 else if(['TIME','DATETIME','TIMESTAMP'].includes(t)&&l){if(!/^[0-6]$/.test(l))throw new Error('Fractional precision must be 0–6.');suffix=`(${l})`;}
 else if(!plain.has(t)||l)throw new Error('Unsupported type or length for '+c.name);
 if((c.unsigned||c.zerofill)&&!numeric.includes(t))throw new Error('Unsigned/Zerofill requires a numeric field.');
 if(c.primary&&c.nullable)throw new Error('Primary key cannot allow NULL.');
 if(c.autoIncrement&&(!integers.includes(t)||c.nullable||(!c.unique&&pk[0]!==c)))throw new Error('AUTO_INCREMENT requires a non-null integer, unique or first primary key.');
 const kind=c.defaultKind||'none';const generated=c.generatedKind||'none';if(!['none','virtual','stored'].includes(generated))throw Error('Invalid generated mode.');if(generated!=='none'&&(kind!=='none'||c.autoIncrement||c.onUpdate||c.primary||!c.nullable))throw Error('Generated fields require NULL and cannot have defaults, primary keys, auto increment or ON UPDATE in compatibility mode.');let def='';if(kind!=='none'&&(c.autoIncrement||/TEXT|BLOB|JSON/.test(t)))throw new Error('Default not supported for '+c.name+' in compatibility mode.');
 if(kind==='null'){if(!c.nullable)throw new Error('NULL default requires nullable field.');def=' DEFAULT NULL';}else if(kind==='literal')def=' DEFAULT '+literal(c.defaultValue||'');else if(kind==='timestamp'){if(!['TIMESTAMP','DATETIME'].includes(t))throw new Error('CURRENT_TIMESTAMP requires temporal field.');def=' DEFAULT CURRENT_TIMESTAMP'+suffix;}else if(kind==='expression')def=' DEFAULT ('+expression(c.defaultValue||'')+')';else if(kind!=='none')throw new Error('Invalid default mode.');
 if(c.onUpdate&&!['TIMESTAMP','DATETIME'].includes(t))throw new Error('ON UPDATE requires TIMESTAMP or DATETIME.');
 if((c.comment||'').length>1024)throw new Error('Column comment exceeds 1024 characters.');
 return `  ${id} ${t}${suffix}${c.unsigned||c.zerofill?' UNSIGNED':''}${c.zerofill?' ZEROFILL':''} ${generated==='none'?(c.nullable?'NULL':'NOT NULL'):'GENERATED ALWAYS AS ('+expression(c.generatedExpression||'')+') '+generated.toUpperCase()}${def}${c.onUpdate?' ON UPDATE CURRENT_TIMESTAMP'+suffix:''}${c.autoIncrement?' AUTO_INCREMENT':''}${c.comment?' COMMENT '+literal(c.comment):''}`;});
 for(const c of columns)if(c.checkExpression?.trim())definitions.push('  CHECK ('+expression(c.checkExpression)+')');
 if(pk.length)definitions.push('  PRIMARY KEY ('+pk.map(c=>identifier(c.name)).join(', ')+')');for(const c of columns.filter(c=>c.unique))definitions.push('  UNIQUE ('+identifier(c.name)+')');
 return `CREATE TABLE ${schemaId}.${tableId} (\n${definitions.join(',\n')}\n)`;
}
