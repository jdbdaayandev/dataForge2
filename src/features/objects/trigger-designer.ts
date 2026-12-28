import {quoteObjectIdentifier as quote,validateObjectIdentity,validObjectIdentifier} from './object-identity';
export interface TriggerDraft {database:string;name:string;table:string;timing:string;event:string;body:string}
export function generateTriggerSql(d:TriggerDraft):string {
 validateObjectIdentity({database:d.database,name:d.name,kind:'trigger'});
 if(!validObjectIdentifier(d.table)) throw new Error('Invalid table identifier');
 if(!['BEFORE','AFTER'].includes(d.timing)||!['INSERT','UPDATE','DELETE'].includes(d.event)) throw new Error('Invalid trigger timing or event');
 const body=d.body.trim();
 if(!body||/\x00|^\s*DELIMITER\b/im.test(body)) throw new Error('Enter a trigger body without client DELIMITER commands');
 return `CREATE TRIGGER ${quote(d.database)}.${quote(d.name)} ${d.timing} ${d.event}\nON ${quote(d.database)}.${quote(d.table)} FOR EACH ROW\n${body.replace(/;\s*$/,'')};`;
}
