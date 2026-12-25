import type {QueryResult} from '../query/query.service';
import {metadataValue as value} from './alter-table';
export type TableOptions={engine:string;charset:string;collation:string;comment:string;autoIncrement:string;rowFormat:string};
export const emptyOptions=():TableOptions=>({engine:'',charset:'',collation:'',comment:'',autoIncrement:'',rowFormat:''});
export type OptionCatalog={engines:string[];charsets:string[];collations:{name:string;charset:string}[]};
export async function loadOptions(run:(sql:string)=>Promise<QueryResult>):Promise<OptionCatalog>{
 const e=await run('SHOW ENGINES'), c=await run('SHOW CHARACTER SET'), l=await run('SHOW COLLATION');
 if(e.truncated||c.truncated||l.truncated)throw Error('Incomplete server options metadata.');
 return {engines:e.rows.filter(r=>['YES','DEFAULT'].includes(value(e,r,'Support')||'')).map(r=>value(e,r,'Engine')||'').filter(Boolean),charsets:c.rows.map(r=>value(c,r,'Charset')||'').filter(Boolean),collations:l.rows.map(r=>({name:value(l,r,'Collation')||'',charset:value(l,r,'Charset')||''})).filter(r=>r.name&&r.charset)};
}
export function optionClauses(o:TableOptions,c:OptionCatalog|null,initial:TableOptions=emptyOptions()):string[]{
 const out:string[]=[];const token=(v:string)=>{if(!/^[a-zA-Z0-9_]+$/.test(v))throw Error('Invalid table option');return v;};
 const changed=(k:keyof TableOptions)=>o[k]!==initial[k];
 if(changed('engine')&&o.engine){if(!c?.engines.includes(o.engine))throw Error('Unsupported engine');out.push('ENGINE = '+token(o.engine));}
 if(changed('charset')||changed('collation')){if(o.charset){if(!c?.charsets.includes(o.charset))throw Error('Unsupported character set');out.push('DEFAULT CHARACTER SET = '+token(o.charset));}if(o.collation){if(!c?.collations.some(x=>x.name===o.collation&&x.charset===o.charset))throw Error('Invalid collation');out.push('COLLATE = '+token(o.collation));}}
 if(changed('comment')){if(Array.from(o.comment).length>2048||/[\\\x00-\x1f\x7f]/.test(o.comment))throw Error('Invalid table comment');out.push("COMMENT = '"+o.comment.replace(/'/g,"''")+"'");}
 if(changed('autoIncrement')&&o.autoIncrement){if(!/^[1-9][0-9]{0,19}$/.test(o.autoIncrement)||(o.autoIncrement.length===20&&o.autoIncrement>"18446744073709551615"))throw Error('Invalid AUTO_INCREMENT value');out.push('AUTO_INCREMENT = '+o.autoIncrement);}
 if(changed('rowFormat')&&o.rowFormat){if(!['DEFAULT','DYNAMIC','FIXED','COMPRESSED','REDUNDANT','COMPACT'].includes(o.rowFormat))throw Error('Invalid row format');out.push('ROW_FORMAT = '+o.rowFormat);}
 return out;
}
