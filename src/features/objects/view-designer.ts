import {quoteObjectIdentifier, validateObjectIdentity} from './object-identity';
export interface ViewDraft {
 database:string; name:string; select:string; algorithm:string; security:string; checkOption:string; mode:string;
}
export function generateViewSql(draft:ViewDraft):string {
 validateObjectIdentity({database:draft.database,name:draft.name,kind:'view'});
 if (!['UNDEFINED','MERGE','TEMPTABLE'].includes(draft.algorithm)) throw new Error('Invalid algorithm');
 if (!['INVOKER','DEFINER'].includes(draft.security)) throw new Error('Invalid SQL security');
 if (!['NONE','LOCAL','CASCADED'].includes(draft.checkOption)) throw new Error('Invalid check option');
 if (!['CREATE','ALTER'].includes(draft.mode)) throw new Error('Invalid operation');
 const body=draft.select.trim().replace(/;\s*$/, '').trim();
 // Conservative preview-only guard, not a SQL parser. Reject comments and delimiters even inside literals.
 if (!/^SELECT\s+\S/i.test(body)||/;|\/\*|\*\/|--|#|[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(body)) throw new Error('Enter one SELECT definition without comments or internal semicolons');
 if (draft.algorithm==='TEMPTABLE'&&draft.checkOption!=='NONE') throw new Error('TEMPTABLE views cannot use a check option');
 return `${draft.mode} ALGORITHM = ${draft.algorithm}\nSQL SECURITY ${draft.security}\nVIEW ${quoteObjectIdentifier(draft.database)}.${quoteObjectIdentifier(draft.name)} AS\n${body}${draft.checkOption==='NONE'?'':`\nWITH ${draft.checkOption} CHECK OPTION`};`;
}
