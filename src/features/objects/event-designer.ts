import {quoteObjectIdentifier as quote,validateObjectIdentity} from './object-identity';
export const eventUnits=['SECOND','MINUTE','HOUR','DAY','WEEK','MONTH','QUARTER','YEAR'] as const;
export interface EventDraft {database:string;name:string;mode:string;at:string;interval:string;unit:string;starts:string;ends:string;preserve:boolean;enabled:boolean;body:string}
function date(value:string):string {
 const m=/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
 if(!m)throw new Error('Enter a date and time');
 const [,y,mo,d,h,mi,s='00']=m; const dt=new Date(Date.UTC(+y,+mo-1,+d,+h,+mi,+s));
 if(+y<1000||dt.getUTCFullYear()!==+y||dt.getUTCMonth()!==+mo-1||dt.getUTCDate()!==+d||dt.getUTCHours()!==+h||dt.getUTCMinutes()!==+mi||dt.getUTCSeconds()!==+s)throw new Error('Invalid date or time');
 return `${y}-${mo}-${d} ${h}:${mi}:${s}`;
}
export function generateEventSql(d:EventDraft):string {
 validateObjectIdentity({database:d.database,name:d.name,kind:'event'});
 let schedule:string;
 if(d.mode==='AT')schedule=`AT '${date(d.at)}'`;
 else if(d.mode==='EVERY'){
 if(!/^[1-9]\d{0,8}$/.test(d.interval)||!eventUnits.some(u=>u===d.unit))throw new Error('Invalid recurring interval');
 const starts=d.starts?date(d.starts):'',ends=d.ends?date(d.ends):'';
 if(starts&&ends&&ends<=starts)throw new Error('End must be after start');
 schedule=`EVERY ${d.interval} ${d.unit}${starts?` STARTS '${starts}'`:''}${ends?` ENDS '${ends}'`:''}`;
 }else throw new Error('Invalid schedule mode');
 const body=d.body.trim();if(!body||/\x00|^\s*DELIMITER\b/im.test(body))throw new Error('Enter an event body without client DELIMITER commands');
 return `CREATE EVENT ${quote(d.database)}.${quote(d.name)}\nON SCHEDULE ${schedule}\nON COMPLETION ${d.preserve?'PRESERVE':'NOT PRESERVE'}\n${d.enabled?'ENABLE':'DISABLE'}\nDO ${body.replace(/;\s*$/,'')};`;
}
