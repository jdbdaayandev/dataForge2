import {quoteIdentifier,type Table} from './query-design';
export const operators=['=','<>','>','>=','<','<=','LIKE','NOT LIKE','BETWEEN','IN','IS NULL','IS NOT NULL'] as const;
export type Operator=typeof operators[number];
export type Filter={id:string;table:string;column:string;operator:Operator;connector:'AND'|'OR';value:string;second:string;kind:'text'|'number'};
function literal(value:string,kind:Filter['kind']):string {
 if(value.length>4096)throw new Error('Filter value too long');
 if(kind==='number'){if(!/^-?\d{1,65}(\.\d{1,30})?$/.test(value))throw new Error('Enter a valid decimal number');return value;}
 if(kind!=='text')throw new Error('Invalid value type');
 // Hex encoding avoids SQL-mode-dependent quote and backslash escaping.
 return value===''?"''":`CONVERT(X'${Array.from(new TextEncoder().encode(value),b=>b.toString(16).padStart(2,'0')).join('')}' USING utf8mb4)`;
}
export function whereSql(tables:Table[],filters:Filter[]):string {
 if(filters.length>50)throw new Error('Too many filters');
 let result='';
 for(const f of filters){
 if(!tables.some(t=>t.name===f.table&&t.columns.some(c=>c.name===f.column))||!operators.includes(f.operator)||!['AND','OR'].includes(f.connector))throw new Error('Invalid filter');
 const col=quoteIdentifier(f.table)+'.'+quoteIdentifier(f.column);let clause=col+' '+f.operator;
 if(f.operator==='IN'){const values=f.value.split('\n');if(values.length>100||!f.value.trim())throw new Error('Enter 1–100 values, one per line');clause+=' ('+values.map(v=>literal(v,f.kind)).join(', ')+')';}
 else if(f.operator==='BETWEEN')clause+=' '+literal(f.value,f.kind)+' AND '+literal(f.second,f.kind);
 else if(f.operator!=='IS NULL'&&f.operator!=='IS NOT NULL')clause+=' '+literal(f.value,f.kind);
 result=result?`(${result} ${f.connector} ${clause})`:clause;
 }
 return result?'\nWHERE '+result:'';
}
