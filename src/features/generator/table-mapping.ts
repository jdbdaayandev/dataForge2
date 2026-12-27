import {references} from './foreign-keys';
import type {Field,Kind} from './generator';
export type Metadata={tables:(string|null)[][];columns:(string|null)[][];keys:(string|null)[][]};
const identifier=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
export function mapTable(meta:Metadata,table:string){
 const fields:Field[]=[], skipped:string[]=[],blocked:string[]=[];
 const fk=new Set(meta.keys.filter(r=>r[0]===table).map(r=>r[2]));
 try{references(meta,table);}catch(e){blocked.push(String(e));}
 for(const [,name,raw,definition,nullable,key,extra,def] of meta.columns.filter(r=>r[0]===table)){
  if(!name)continue;
  const optional=nullable==='YES'||def!==null;
  if(/auto_increment|virtual generated|stored generated|persistent generated/i.test(extra??'')){skipped.push(`${name}: server generated`);continue;}
  let kind:Kind|undefined;
  const type=raw?.toLowerCase(), n=name.toLowerCase();
  const length=Number(/\((\d+)\)/.exec(definition??'')?.[1]??0);
  if(identifier.test(name)&&!fk.has(name)&&!key&&!/zerofill/i.test(definition??'')){
   if(/^(password|passwd|password_hash|user_password|pwd)$/.test(n)){
    if(['text','mediumtext','longtext'].includes(type??'')||(['varchar','char'].includes(type??'')&&length>=60))kind='bcrypt_test_password';
    else {blocked.push(`${name}: bcrypt requires at least 60 characters; configure a compatible test credential.`);continue;}
   }else if(/^(username|user_name|login_name)$/.test(n)&&(['text','mediumtext','longtext'].includes(type??'')||(['varchar','char'].includes(type??'')&&length>=18)))kind='username';
   else if(type==='tinyint'&&length===1)kind='boolean';
   else if(['smallint','mediumint','int','bigint'].includes(type??''))kind='integer';
   else if(type==='date')kind='date';
   else if(['text','mediumtext','longtext'].includes(type??'')||(['varchar','char'].includes(type??'')&&length>=32))kind=n.includes('email')&& (length>=64||type?.includes('text'))?'email':n.includes('city')?'city':n.includes('first_name')?'first_name':n.includes('last_name')?'last_name':n.includes('name')?'full_name':'text';
  }
  if(fk.has(name)){
   if(identifier.test(name)&&['tinyint','smallint','mediumint','int','bigint'].includes(type??'')&&!['PRI','UNI'].includes(key??''))kind='integer';
   else {blocked.push(`${name}: unsupported foreign key type or unique key`);continue;}
  }
  if(kind)fields.push({name,kind});else (optional?skipped:blocked).push(`${name}: ${fk.has(name)?'foreign key':key?'indexed/key column':'unsupported type or size'}`);
 }
 if(!fields.length)blocked.push('No safely mapped columns.');
 if(fields.length>32)blocked.push('More than 32 mapped columns.');
 return {fields,skipped,blocked};
}
