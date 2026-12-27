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
   else if(type==='datetime')kind='datetime';
   else if(['text','mediumtext','longtext'].includes(type??'')||(['varchar','char'].includes(type??'')&&length>=32))kind=n.includes('email')&& (length>=64||type?.includes('text'))?'email':n.includes('city')?'city':n.includes('first_name')?'first_name':n.includes('last_name')?'last_name':n.includes('name')?'full_name':'text';
  }
  if(fk.has(name)){
   if(identifier.test(name)&&['tinyint','smallint','mediumint','int','bigint'].includes(type??'')&&!['PRI','UNI'].includes(key??''))kind='integer';
   else {blocked.push(`${name}: unsupported foreign key type or unique key`);continue;}
  }
  if(kind)fields.push({name,kind});else (optional?skipped:blocked).push(`${name}: ${fk.has(name)?'foreign key':key?'indexed/key column':'unsupported type or size'}`);
 }
 // Only derive mapped fields from safely mapped, non-reference source columns.
 const named=(names:string[])=>fields.filter(f=>names.includes(f.name.toLowerCase()));
 const birth=named(['birth_date','birthdate','date_of_birth','dob']);
 const age=named(['age']);
 if(birth.length===1&&birth[0].kind==='date'&&!fk.has(birth[0].name)){
  birth[0].rules={start:'1950-01-01',end:'2005-12-31'};
  if(age.length===1&&age[0].kind==='integer'&&!fk.has(age[0].name))age[0].kind='age_from_birth';
 }
 for(const [sources,targets,kind] of [
  [['created_at','created_date'],['updated_at','updated_date'],'updated_from_created'],
  [['start_date','start_at'],['end_date','end_at'],'end_from_start']
 ] as const){
  const a=named([...sources]),b=named([...targets]);
  if(a.length===1&&b.length===1&&['date','datetime'].includes(a[0].kind)&&a[0].kind===b[0].kind&&!fk.has(a[0].name)&&!fk.has(b[0].name))b[0].kind=kind;
 }
 if(!fields.length)blocked.push('No safely mapped columns.');
 if(fields.length>32)blocked.push('More than 32 mapped columns.');
 return {fields,skipped,blocked};
}
