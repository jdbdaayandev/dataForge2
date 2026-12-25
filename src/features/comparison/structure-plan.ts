import type {DefinitionDifference} from './comparison.service';
export function quoteIdentifier(value:string):string {
 if(!value || Array.from(value).length>64 || /[\x00-\x1f\x7f]/.test(value)) throw Error('Invalid identifier');
 return '`'+value.replace(/`/g,'``')+'`';
}
export function previewChange(row:DefinitionDifference,target:string):{sql:string|null;reason:string} {
 if(row.status==='Identical')return {sql:null,reason:'No change required'};
 if(row.status==='Target only')return {sql:null,reason:'Automatic DROP is disabled to protect target data'};
 if(row.status==='Different')return {sql:null,reason:'ALTER requires dependency and data-loss validation; manual review required'};
 if(!row.sourceDdl || row.targetDdl!==null)return {sql:null,reason:'Missing or inconsistent definition'};
 const prefix='CREATE TABLE '+quoteIdentifier(row.table)+' (';
 if(!row.sourceDdl.startsWith(prefix))return {sql:null,reason:'Unsupported CREATE TABLE format'};
 const body=row.sourceDdl.slice(prefix.length);
 // Conservative exclusions, including matches inside comments or literals.
 if(/REFERENCES|FOREIGN|TABLESPACE|DIRECTORY|PARTITION|CONNECTION|UNION|;|\/\*|--|#|\\|FEDERATED|MERGE|CONNECT/i.test(body))return {sql:null,reason:'Definition requires dependency or special-option review'};
 return {sql:'CREATE TABLE '+quoteIdentifier(target)+'.'+quoteIdentifier(row.table)+' ('+body+';',reason:'Create missing table (structure only)'};
}
