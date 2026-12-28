import { analyzeIndexes, type IndexDefinition, type IndexCandidate } from './index-engine';
export type MetadataRow = Record<string, string | null>;
export type MetadataQuery = (connectionId: string, sql: string) => Promise<readonly MetadataRow[]>;
export interface ForeignKey { name: string; columns: string[] }
export interface IndexSnapshot { indexes: IndexDefinition[]; foreignKeys: ForeignKey[]; columns: string[]; unsupported: string[] }
const ident = (s: string) => { if (!s || s.length > 64 || /[\x00-\x1f]/.test(s)) throw new Error('Invalid identifier'); return '`'+s.replace(/`/g,'``')+'`'; };
const literal = (s: string) => 'CONVERT(0x'+Array.from(new TextEncoder().encode(s), b=>b.toString(16).padStart(2,'0')).join('')+' USING utf8mb4)';
export function metadataQueries(schema:string, table:string) {
 const target = ident(schema)+'.'+ident(table);
 const filter = `TABLE_SCHEMA = ${literal(schema)} AND TABLE_NAME = ${literal(table)}`;
 return [`SHOW INDEX FROM ${target}`, `SHOW FULL COLUMNS FROM ${target}`, `SELECT CONSTRAINT_NAME, COLUMN_NAME, ORDINAL_POSITION FROM information_schema.KEY_COLUMN_USAGE WHERE ${filter} AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION`] as const;
}
const field = (r:MetadataRow,k:string) => r[Object.keys(r).find(x=>x.toLowerCase()===k.toLowerCase()) ?? k];
const required = (r:MetadataRow,k:string) => { const v=field(r,k); if(typeof v!=='string'||!v) throw new Error('Missing metadata: '+k); return v; };
const integer = (v:string) => { if(!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v))||Number(v)<1) throw new Error('Invalid metadata ordinal'); return Number(v); };
export function parseMetadata(rows:readonly MetadataRow[], columns:readonly MetadataRow[], keys:readonly MetadataRow[]):IndexSnapshot {
 if(rows.length>8192||columns.length>4096||keys.length>8192) throw new Error('Metadata limit exceeded');
 const names=columns.map(r=>required(r,'Field')); if(new Set(names.map(n=>n.toLowerCase())).size!==names.length) throw new Error('Duplicate column metadata'); if(!names.length) throw new Error('Table metadata unavailable');
 const groups=new Map<string,MetadataRow[]>(); for(const r of rows){const n=required(r,'Key_name'); groups.set(n,[...(groups.get(n)??[]),r]);}
 const indexes:IndexDefinition[]=[]; const unsupported:string[]=[];
 for(const [name,group] of groups){
 const sorted=group.slice().sort((a,b)=>integer(required(a,'Seq_in_index'))-integer(required(b,'Seq_in_index')));
 if(sorted.some((r,i)=>integer(required(r,'Seq_in_index'))!==i+1)) throw new Error('Incomplete index metadata');
 const first=sorted[0]; const unique=required(first,'Non_unique'); if(unique!=='0'&&unique!=='1') throw new Error('Invalid uniqueness');
 if(sorted.some(r=>['Non_unique','Index_type','Visible','Ignored'].some(k=>field(r,k)!==field(first,k)))) throw new Error('Inconsistent index metadata');
 const type=required(first,'Index_type'); const visible=(field(first,'Visible')==null||field(first,'Visible')==='YES')&&(field(first,'Ignored')==null||field(first,'Ignored')==='NO');
 if(sorted.some(r=>!field(r,'Column_name')||!['A','D'].includes(field(r,'Collation')??'')||!names.includes(field(r,'Column_name')!))){unsupported.push(name);continue;}
 indexes.push({name,unique:unique==='0',primary:name==='PRIMARY',visible,type,parts:sorted.map(r=>({column:required(r,'Column_name'),direction:field(r,'Collation')==='D'?'DESC':'ASC',prefixLength:field(r,'Sub_part')==null?null:integer(required(r,'Sub_part'))}))});
 }
 const fk=new Map<string,MetadataRow[]>(); for(const r of keys){const n=required(r,'CONSTRAINT_NAME');fk.set(n,[...(fk.get(n)??[]),r]);}
 const foreignKeys=Array.from(fk,([name,rs])=>{ const sorted=rs.slice().sort((a,b)=>integer(required(a,'ORDINAL_POSITION'))-integer(required(b,'ORDINAL_POSITION'))); if(sorted.some((r,i)=>integer(required(r,'ORDINAL_POSITION'))!==i+1||!names.includes(required(r,'COLUMN_NAME')))) throw new Error('Incomplete foreign key metadata'); return {name,columns:sorted.map(r=>required(r,'COLUMN_NAME'))}; });
 return {indexes,foreignKeys,columns:names,unsupported};
}
export async function collectIndexMetadata(query:MetadataQuery, connectionId:string,schema:string,table:string):Promise<IndexSnapshot>{
 if(!connectionId.trim()) throw new Error('Connection required'); const [a,b,c]=metadataQueries(schema,table);
 return parseMetadata(await query(connectionId,a),await query(connectionId,b),await query(connectionId,c));
}
export function analyzeSnapshot(snapshot:IndexSnapshot,candidates:readonly IndexCandidate[]=[]){
 const lower=(s:string)=>s.toLowerCase();
 if(candidates.some(c=>c.columns.some(x=>!snapshot.columns.some(n=>lower(n)===lower(x))))) throw new Error('Unknown candidate column');
 return analyzeIndexes(snapshot.indexes,candidates).filter(f=>!f.index||!snapshot.foreignKeys.some(k=>k.columns.every((c,i)=>lower(c)===lower(f.columns[i]??''))));
}
