import {quoteObjectIdentifier as quote,validateObjectIdentity,validObjectIdentifier} from './object-identity';
export interface FunctionParameter {name:string;type:string}
export interface FunctionDraft {database:string;name:string;parameters:FunctionParameter[];returnType:string;security:string;access:string;deterministic:boolean;body:string;comment:string}
const validType=(type:string)=>/^(?:(?:TINYINT|SMALLINT|MEDIUMINT|INT|INTEGER|BIGINT)(?: UNSIGNED)?|(?:DECIMAL|NUMERIC)\([1-9]\d?,\s*\d{1,2}\)(?: UNSIGNED)?|(?:VARCHAR|CHAR|VARBINARY|BINARY)\([1-9]\d{0,4}\)|DATE|DATETIME(?:\([0-6]\))?|TIMESTAMP(?:\([0-6]\))?|TIME(?:\([0-6]\))?|TEXT|BLOB|DOUBLE|FLOAT|BOOLEAN)$/.test(type);
export function generateFunctionSql(d:FunctionDraft):string {
 validateObjectIdentity({database:d.database,name:d.name,kind:'function'});
 if(!['INVOKER','DEFINER'].includes(d.security)||!['CONTAINS SQL','NO SQL','READS SQL DATA','MODIFIES SQL DATA'].includes(d.access)) throw new Error('Invalid routine characteristics');
 if(/[\\'\x00-\x1f\x7f]/.test(d.comment)||new TextEncoder().encode(d.comment).length>64) throw new Error('Use a plain comment of at most 64 bytes');
 const names=new Set<string>();
 const params=d.parameters.map(p=>{const name=p.name.toLowerCase(),type=p.type.trim().toUpperCase();if(!validObjectIdentifier(p.name)||names.has(name))throw new Error('Invalid or duplicate parameter');names.add(name);
 if(!validType(type))throw new Error('Unsupported parameter type');return `${quote(p.name)} ${type}`;});
 const returnType=d.returnType.trim().toUpperCase();if(!validType(returnType))throw new Error('Unsupported return type');
 const body=d.body.trim();if(!body||!/^\s*(?:RETURN\b|BEGIN\b)/i.test(body)||/\x00|^\s*DELIMITER\b/im.test(body))throw new Error('Enter a routine body without client DELIMITER commands');
 return `CREATE FUNCTION ${quote(d.database)}.${quote(d.name)}(${params.join(', ')}) RETURNS ${returnType}\n${d.deterministic?'DETERMINISTIC':'NOT DETERMINISTIC'}\n${d.access}\nSQL SECURITY ${d.security}\nCOMMENT '${d.comment}'\n${body.replace(/;\s*$/,'')};`;
}
