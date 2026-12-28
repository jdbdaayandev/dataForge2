export interface SqlAdvice { code: string; severity: 'info' | 'warning'; message: string; offset: number }
export interface SqlAnalysis { findings: SqlAdvice[]; supported: boolean; reason?: string }
interface Token { text: string; offset: number; depth: number }
// Conservative MySQL lexer: never interprets quoted values or ordinary comments as SQL.
function tokenize(sql: string): Token[] {
 const tokens: Token[] = []; let i=0, depth=0;
 while(i<sql.length){
  const start=i,c=sql[i];
  if(/\s/.test(c)){i++;continue;}
  if(c==='#'||(sql.startsWith('--',i)&&/\s/.test(sql[i+2]??' '))){while(i<sql.length&&sql[i]!=='\n'&&sql[i]!=='\r')i++;continue;}
  if(sql.startsWith('/*',i)){if(/^\/\*(?:!|M!)/i.test(sql.slice(i,i+4)))throw Error('Executable comments are unsupported.');const end=sql.indexOf('*/',i+2);if(end<0)throw Error('Unclosed comment.');i=end+2;continue;}
  if(c==='\''||c==='"'||c==='`'){i++;let closed=false;while(i<sql.length){if(sql[i]==='\\'&&c!=='`')throw Error('Backslash escapes depend on SQL mode.');if(sql[i]===c){i++;if(sql[i]===c){i++;continue;}closed=true;break;}i++;}if(!closed)throw Error('Unclosed quoted value.');tokens.push({text:'<quoted>',offset:start,depth});continue;}
  if(c===')'){if(--depth<0)throw Error('Unbalanced parentheses.');}
  if(/[a-zA-Z0-9_$]/.test(c)){while(i<sql.length&&/[a-zA-Z0-9_$]/.test(sql[i]))i++;}else i++;
  tokens.push({text:sql.slice(start,i).toUpperCase(),offset:start,depth});if(c==='(')depth++;
 }
 if(depth!==0)throw Error('Unbalanced parentheses.');return tokens;
}
export function analyzeSql(sql:string):SqlAnalysis {
 if(typeof sql!=='string'||sql.length>250000)return {supported:false,findings:[],reason:'SQL exceeds analysis limit.'};
 let tokens:Token[];try{tokens=tokenize(sql);}catch(e){return {supported:false,findings:[],reason:(e as Error).message};}
 const top=tokens.filter(t=>t.depth===0);if(top.at(-1)?.text===';')top.pop();
 if(tokens.some(t=>t.text===';'&&t.depth!==0)||top.some(t=>t.text===';')||!['SELECT','UPDATE','DELETE'].includes(top[0]?.text??'')||top.some(t=>['UNION','INTERSECT','EXCEPT'].includes(t.text)))return {supported:false,findings:[],reason:'Only single, simple SELECT, UPDATE or DELETE statements are analyzed.'};
 if(top.length<2)return {supported:false,findings:[],reason:'Incomplete SQL statement.'};
 const findings:SqlAdvice[]=[];const add=(code:string,severity:SqlAdvice['severity'],message:string,t:Token)=>findings.push({code,severity,message,offset:t.offset});
 const has=(s:string)=>top.some(t=>t.text===s);const first=top[0];
 if(first.text==='SELECT'){
  const from=top.findIndex(t=>t.text==='FROM');const projection=from<0?[]:top.slice(1,from);
  const star=projection.find((t,i)=>t.text==='*'&&(i===0||['.',',','DISTINCT','ALL'].includes(projection[i-1].text)));
  if(star)add('select-star','info','Select only needed columns to reduce transfer size.',star);
  if(from>=0&&!has('LIMIT'))add('unbounded-select','info','Consider a LIMIT for interactive browsing; full results may be intentional.',first);
  const order=top.find((t,i)=>t.text==='ORDER'&&top[i+1]?.text==='BY'&&top[i+2]?.text==='RAND'&&top[i+3]?.text==='(');
  if(order)add('random-sort','warning','ORDER BY RAND() can require sorting many rows. Inspect the execution plan.',order);
 }
 if(['UPDATE','DELETE'].includes(first.text)&&!has('WHERE'))add('missing-where','warning','No top-level WHERE clause detected. Verify the intended affected rows before execution.',first);
 return {supported:true,findings};
}
