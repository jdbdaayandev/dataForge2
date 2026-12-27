import {quoteIdentifier,type Table} from './query-design';
export const aggregates=['','COUNT','SUM','AVG','MIN','MAX'] as const;
export type Aggregate=typeof aggregates[number];
export type FieldOption={aggregate:Aggregate;alias:string;group:boolean;sort:''|'ASC'|'DESC';having:string};
export type Options={fields:Record<string,FieldOption>;distinct:boolean;limit:string;offset:string};
export const defaultField:FieldOption={aggregate:'',alias:'',group:false,sort:'',having:''};
export const fieldKey=(table:string,column:string)=>JSON.stringify([table,column]);
export const emptyOptions=():Options=>({fields:{},distinct:false,limit:'',offset:''});
export function optionSql(base:string,where:string,tables:Table[],selected:Record<string,string[]>,options:Options):string{
 if(base.startsWith('--'))return base;
 const q=quoteIdentifier;
 const fields=tables.flatMap(t=>t.columns.filter(c=>(selected[t.name]??[]).includes(c.name)).map(c=>({col:q(t.name)+'.'+q(c.name),...defaultField,...options.fields[fieldKey(t.name,c.name)]})));
 if(!fields.length)throw new Error('Select columns');
 const grouped=fields.some(f=>f.group||f.aggregate);
 const aliases=new Set<string>();
 for(const f of fields){if(!aggregates.includes(f.aggregate)||!['','ASC','DESC'].includes(f.sort))throw new Error('Invalid field option');if(f.aggregate&&f.group)throw new Error('Aggregate columns cannot be grouped');if(grouped&&!f.aggregate&&!f.group)throw new Error('Group every non-aggregate selected column');if(f.alias){if(f.alias.length>64||aliases.has(f.alias.toLowerCase()))throw new Error('Invalid or duplicate alias');aliases.add(f.alias.toLowerCase());}if(f.having&&(!f.aggregate||! /^-?\d{1,35}(\.\d{1,30})?$/.test(f.having)))throw new Error('HAVING requires an aggregate and numeric threshold');}
 const expr=(f:typeof fields[number])=>f.aggregate?`${f.aggregate}(${f.col})`:f.col;
 const from=base.indexOf('\nFROM ');if(from<0)throw new Error('Invalid base query');
 let sql='SELECT '+(options.distinct?'DISTINCT ':'')+'\n  '+fields.map(f=>expr(f)+(f.alias?' AS '+q(f.alias):'')).join(',\n  ')+base.slice(from,-1)+where;
 const group=fields.filter(f=>f.group);if(group.length)sql+='\nGROUP BY '+group.map(f=>f.col).join(', ');
 const having=fields.filter(f=>f.having);if(having.length)sql+='\nHAVING '+having.map(f=>expr(f)+' >= '+f.having).join(' AND ');
 const sort=fields.filter(f=>f.sort);if(sort.length)sql+='\nORDER BY '+sort.map(f=>expr(f)+' '+f.sort).join(', ');
 const integer=(s:string)=>{if(!/^\d{1,9}$/.test(s))throw new Error('Enter a nonnegative integer up to 999999999');return String(Number(s));};
 if(options.limit)sql+='\nLIMIT '+integer(options.limit)+(options.offset?' OFFSET '+integer(options.offset):'');else if(options.offset)throw new Error('OFFSET requires LIMIT');
 return sql+';';
}
