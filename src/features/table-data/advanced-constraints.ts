// Deliberately restricted expression grammar: no strings, comments, subqueries or raw SQL clauses.
export function expression(value:string):string {
 const s=value.trim(); if(!s||s.length>1024)throw Error('Enter an expression (maximum 1024 characters).');
 const tokens=s.match(/\s+|\d+(?:\.\d+)?|[A-Za-z_][A-Za-z_0-9]*|<=|>=|<>|!=|[()+*/%<>=,-]/g)??[];
 if(tokens.join('')!==s||/--|\/\*|\*\//.test(s))throw Error('Unsupported expression syntax.');
 const words=new Set(['AND','OR','NOT','IS','NULL','TRUE','FALSE','ABS','ROUND','LOWER','UPPER','LENGTH','CHAR_LENGTH','COALESCE','IFNULL','CONCAT','CURRENT_TIMESTAMP']);
 const forbidden=new Set(['SELECT','FROM','WHERE','UNION','ALTER','DROP','CREATE','INSERT','UPDATE','DELETE','INTO','OUTFILE','LOAD_FILE','SLEEP','BENCHMARK','SET','DEFAULT','CHECK','REFERENCES','CONSTRAINT','AS','GENERATED','VIRTUAL','STORED']);
 let depth=0;for(let i=0;i<tokens.length;i++){const t=tokens[i];if(t==='(')depth++;if(t===')'&&--depth<0)throw Error('Unbalanced expression.');if(/^[a-z_]/i.test(t)){const u=t.toUpperCase();if(forbidden.has(u))throw Error('Unsupported expression keyword: '+t);const next=tokens.slice(i+1).find(x=>x.trim());if(next==='('&&!words.has(u))throw Error('Unsupported function: '+t);}}
 if(depth!==0)throw Error('Unbalanced expression.');return s;
}
export function requireAdvancedVersion(version:string,feature:'generated'|'default'|'check'){
 const maria=/mariadb/i.test(version);const v=(maria?version.replace(/^5\.5\.5-/,''):version).match(/^(\d+)\.(\d+)\.(\d+)/);if(!v)throw Error('Cannot verify server version for advanced constraints.');const n=Number(v[1])*1000000+Number(v[2])*1000+Number(v[3]);const min=maria?(feature==='generated'?10002000:10002001):(feature==='generated'?5007006:feature==='default'?8000013:8000016);if(n<min)throw Error('Server '+version+' does not support this advanced feature in DataForge.');
}
