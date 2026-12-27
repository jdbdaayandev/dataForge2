import {generateModelSql} from './model-sql';
import {displayType,type ModelTable} from './model-schema';
import type {ForeignKey} from './model-relationships';
import type {Metadata} from './model-reverse';
type Table={id:string;data:ModelTable};
type Relation={source:string;target:string;data?:ForeignKey};
export function compareModel(tables:Table[],relations:Relation[],metadata:Metadata){
 generateModelSql(tables,relations);
 const lines:string[]=[];const missing:Table[]=[];
 const key=(s:string|null)=>s?.toLowerCase()??'';
 for(const t of tables){
 const matches=metadata.tables.filter(r=>key(r[0])===key(t.data.name));
 if(!matches.length){missing.push(t);lines.push(`Missing table: ${t.data.name}`);continue;}
 if(matches.length!==1||matches[0][0]!==t.data.name){lines.push(`Review table name casing: ${t.data.name}`);continue;}
 const row=matches[0];if(key(row[1])!==key(t.data.engine)|| (row[2]??'')!==t.data.comment)lines.push(`Review table properties: ${t.data.name}`);
 const cols=metadata.columns.filter(r=>r[0]===t.data.name);
 for(const c of t.data.columns){const r=cols.find(r=>key(r[1])===key(c.name));if(!r){lines.push(`Missing column: ${t.data.name}.${c.name}`);continue;}
 const actual=(r[3]??'').toUpperCase().replace(/^(BIGINT|INT|SMALLINT|TINYINT)\(\d+\)$/,'$1');
 if(r[1]!==c.name||actual!==displayType(c).toUpperCase()||(r[4]==='YES')!==c.nullable||(r[5]==='PRI')!==c.primary||(r[6]??'')!==(c.autoIncrement?'auto_increment':'')||(r[7]??'')!==c.defaultValue||(r[8]??'')!==c.comment)lines.push(`Review column definition: ${t.data.name}.${c.name}`);
 }
 for(const r of cols)if(!t.data.columns.some(c=>key(c.name)===key(r[1])))lines.push(`Target-only column (preserved): ${t.data.name}.${r[1]}`);
 }
 for(const r of metadata.tables)if(!tables.some(t=>key(t.data.name)===key(r[0])))lines.push(`Target-only table (preserved): ${r[0]}`);
 const ids=new Set(missing.map(t=>t.id));
 for(const r of relations)lines.push(`Review foreign key manually: ${r.data?.name??'Unnamed'}`);
 const sql=missing.length?generateModelSql(missing,[]):'';
 return {lines,sql,missing:ids.size};
}
