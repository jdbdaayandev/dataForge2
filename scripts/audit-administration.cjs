const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..', 'src-tauri/src');
const modules = ['account_administration','process_administration','server_variables','server_status','innodb_diagnostics','table_maintenance','storage_analysis'];
let failures = 0, count = 0;
function check(ok, label) { count++; if (!ok) failures++; console.log(`${ok?'PASS':'FAIL'} ${label}`); }
const lib = fs.readFileSync(path.join(root,'lib.rs'),'utf8');
for (const mod of modules) {
 const src = fs.readFileSync(path.join(root,mod+'.rs'),'utf8');
 const commands = [...src.matchAll(/#\[tauri::command\]\s*pub async fn (\w+)\([^]*?\)\s*->[^]*?\{/g)];
 check(commands.length>0,mod+' commands found');
 for(const m of commands) {
  const body = src.slice(m.index+m[0].length, m.index+m[0].length+600);
  check(/window\.label\(\)\s*!=\s*"main"/.test(body),m[1]+' main-window guard');
  check(lib.includes(mod+'::'+m[1]),m[1]+' registered');
  if (/database_(change_|modify_|process_kill|maintenance_run)/.test(m[1])) check(/!confirmed/.test(body),m[1]+' confirmation guard');
 }
}
const mysql = fs.readFileSync(path.join(root,'database/mysql.rs'),'utf8');
check(mysql.includes('options.disable_statement_logging()'),'SQLx statement logging disabled (source marker)');
console.log(`${count-failures}/${count} source checks passed. Not a security certification.`);
process.exitCode = failures ? 1 : 0;
