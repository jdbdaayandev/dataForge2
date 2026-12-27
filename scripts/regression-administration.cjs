const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
let total=0, failed=0;
function check(ok,label){total++;if(!ok)failed++;console.log(`${ok?'PASS':'FAIL'} ${label}`);}
function read(p){try{return fs.readFileSync(path.join(root,p),'utf8');}catch{check(false,`Missing ${p}`);return '';}}
const rust='src-tauri/src/', ui='src/features/administration/';
const lib=read(rust+'lib.rs');
const registry=lib.split('tauri::generate_handler![')[1]?.split(']')[0]??'';
const modules=['account_administration','process_administration','server_variables','server_status','innodb_diagnostics','table_maintenance','storage_analysis'];
for(const mod of modules){
 const src=read(rust+mod+'.rs');
 check(new RegExp(`\\bmod\\s+${mod}\\s*;`).test(lib),`${mod} module declaration`);
 const commands=[...src.matchAll(/#\[tauri::command\]\s*pub async fn (\w+)\(/g)];
 check(commands.length>0,`${mod} commands present`);
 for(const [,name] of commands){const count=(registry.match(new RegExp(`\\b${mod}::${name}\\b`,'g'))||[]).length;check(count===1,`${name} registered exactly once`);}
}
const workspace=read(ui+'AdministrationWorkspace.tsx');
for(const component of ['UserManagement','ProcessMonitor','ServerVariables','ServerStatus','PerformanceDashboard','InnodbDiagnostics','Maintenance','StorageAnalysis']){
 check(read(ui+component+'.tsx').length>0,`${component} source present`);
 check(new RegExp(`<${component}\\b`).test(workspace),`${component} mounted by workspace`);
}
for(const file of ['tests/performance-metrics.test.ts','tests/innodb-analysis.test.ts','tests/storage-metrics.test.ts'])check(read(file).length>0,`${file} present`);
const audit=spawnSync(process.execPath,[path.join(root,'scripts/audit-administration.cjs')],{cwd:root,stdio:'inherit'});
check(audit.status===0,'Administration security source audit');
console.log(`${total-failed}/${total} integration checks passed. Source checks only; run runtime tests separately.`);
process.exitCode=failed?1:0;
