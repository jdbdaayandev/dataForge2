import { selectSql, type Table, type Join } from './query-design';
import { whereSql, type Filter } from './query-filters';
import { optionSql, type Options } from './query-options';

export function compileQuery(schema:string,tables:Table[],selected:Record<string,string[]>,joins:Join[],filters:Filter[],options:Options):{sql:string;valid:boolean} {
 try {
  if(new Set(tables.map(t=>t.name)).size!==tables.length) throw new Error('Duplicate table');
  for(const [table,columns] of Object.entries(selected)) {
   if(columns.length && !columns.every(c=>tables.some(t=>t.name===table&&t.columns.some(x=>x.name===c)))) throw new Error('Selected column no longer exists');
  }
  const base=selectSql(schema,tables,selected,joins);
  if(base.startsWith('--')) return {sql:base,valid:false};
  return {sql:optionSql(base,whereSql(tables,filters),tables,selected,options),valid:true};
 } catch(error) {return {sql:'-- '+(error instanceof Error?error.message:'Invalid query design'),valid:false};}
}
