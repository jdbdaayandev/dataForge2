import {generateModelSql} from './model-sql';
import {displayType,type ModelTable} from './model-schema';
import {foreignKeyPairs,type ForeignKey} from './model-relationships';
import type {Metadata} from './model-reverse';
type Table={id:string;data:ModelTable};
type Relation={source:string;target:string;data?:ForeignKey};
type Row=(string|null)[];
const key=(s:string|null)=>s?.toLowerCase()??'';
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const type=(s:string)=>s.toUpperCase().replace(/^(BIGINT|INT|SMALLINT|TINYINT)\(\d+\)(?= |$)/,'$1').replace(/^(DATETIME|TIMESTAMP|TIME)\(0\)$/,'$1');
const groups=(rows:Row[])=>{const m=new Map<string,Row[]>();for(const r of rows){const k=key(r[1]);m.set(k,[...(m.get(k)??[]),r]);}return m;};
export function compareModel(tables:Table[],relations:Relation[],metadata:Metadata,schema?:string){
 generateModelSql(tables,relations);
 const lines:string[]=[];const missing:Table[]=[];
 if(!metadata.indexes)lines.push('Index and primary key order metadata unavailable; comparison incomplete.');
 for(const t of tables){
 const name=t.data.name;
 const matches=metadata.tables.filter(r=>key(r[0])===key(name));
 if(!matches.length){missing.push(t);lines.push(`Missing table: ${name}`);continue;}
 if(matches.length!==1||matches[0][0]!==name){lines.push(`Review table name casing: ${name}`);continue;}
 const row=matches[0];if(key(row[1])!==key(t.data.engine)||(row[2]??'')!==t.data.comment)lines.push(`Review table properties: ${name}`);
 const cols=metadata.columns.filter(r=>r[0]===name);
 for(const c of t.data.columns){const r=cols.find(r=>key(r[1])===key(c.name));if(!r){lines.push(`Missing column: ${name}.${c.name}`);continue;}
 const extra=(r[6]??'').toLowerCase();const update=/on update current_timestamp(?:\([0-6]?\))?/i.test(extra);
 const remainder=extra.replace(/on update current_timestamp(?:\([0-6]?\))?/ig,'').replace(/auto_increment|default_generated/ig,'').trim();
 const expectedType=c.type==='BOOLEAN'?'TINYINT':type(displayType(c));
 const precision=c.length&&c.length!=='0'?`(${c.length})`:'';
 const expectedDefault=c.defaultValue.toUpperCase()==='CURRENT_TIMESTAMP'&&['DATETIME','TIMESTAMP'].includes(c.type)?'CURRENT_TIMESTAMP'+precision:c.defaultValue;
 const normalizeTimestamp=(v:string)=>/^current_timestamp(?:\(\)|\(0\))?$/i.test(v)?'CURRENT_TIMESTAMP':/^current_timestamp\([1-6]\)$/i.test(v)?v.toUpperCase():v;
 const defaultMatches=r[7]===null?(c.defaultValue===''||c.defaultValue==='NULL'):normalizeTimestamp(r[7])===normalizeTimestamp(expectedDefault);
 if(r[1]!==c.name||type(r[3]??'')!==expectedType||(r[4]==='YES')!==c.nullable||(r[5]==='PRI')!==c.primary||/auto_increment/i.test(extra)!==c.autoIncrement||update!==!!c.onUpdateCurrentTimestamp||remainder||!defaultMatches||(r[8]??'')!==c.comment)lines.push(`Review column definition: ${name}.${c.name}`);
 }
 for(const r of cols)if(!t.data.columns.some(c=>key(c.name)===key(r[1])))lines.push(`Target-only column (preserved; dropping may lose data): ${name}.${r[1]}`);
 if(metadata.indexes){const actual=groups(metadata.indexes.filter(r=>r[0]===name));
 const expected=[{name:'PRIMARY',unique:true,columns:t.data.columns.filter(c=>c.primary).map(c=>c.id)},...(t.data.indexes??[])].filter(i=>i.columns.length);
 for(const i of expected){const rows=actual.get(key(i.name));if(!rows){lines.push(`Missing index: ${name}.${i.name}`);continue;}
 const ordered=[...rows].sort((a,b)=>Number(a[4])-Number(b[4]));
 if(!same(ordered.map(r=>r[3]),i.columns.map(id=>t.data.columns.find(c=>c.id===id)?.name))||ordered.some((r,j)=>r[2]!== (i.unique?'0':'1')||Number(r[4])!==j+1||r[5]!==null||r[6]!=='BTREE'||r[7]==='D'))lines.push(`Review index definition: ${name}.${i.name}`);
 }
 for(const [k,rows] of actual)if(!expected.some(i=>key(i.name)===k))lines.push(`Target-only index (preserved): ${name}.${rows[0][1]}`);
 }
 const actualKeys=groups(metadata.keys.filter(r=>r[0]===name));const expectedKeys=relations.filter(r=>r.source===t.id);
 for(const r of expectedKeys){const f=r.data!;const parent=tables.find(x=>x.id===r.target)!;const rows=actualKeys.get(key(f.name));if(!rows){lines.push(`Missing foreign key: ${name}.${f.name}`);continue;}
 const pairs=foreignKeyPairs(f).map(p=>[t.data.columns.find(c=>c.id===p.childColumn)?.name,parent.data.columns.find(c=>c.id===p.parentColumn)?.name]);
 if(!schema||!same(rows.map(x=>[x[2],x[5]]),pairs)||rows.some(x=>x[3]!==schema||x[4]!==parent.data.name||x[6]!==f.onDelete||x[7]!==f.onUpdate))lines.push(`Review foreign key definition: ${name}.${f.name}`);
 }
 for(const [k,rows] of actualKeys)if(!expectedKeys.some(r=>key(r.data!.name)===k))lines.push(`Target-only foreign key (preserved): ${name}.${rows[0][1]}`);
 }
 for(const r of metadata.tables)if(!tables.some(t=>key(t.data.name)===key(r[0])))lines.push(`Target-only table (preserved; dropping may lose data): ${r[0]}`);
 const sql=missing.length?generateModelSql(missing,[],{database:schema}):'';
 return {lines,sql,missing:missing.length};
}
