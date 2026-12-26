const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const checks = [
 ['Density stylesheet wired','src/main.tsx',['./styles/ui-density.css']],
 ['Density stylesheet present','src/styles/ui-density.css',[]],
 ['Table semantic colors','src/features/table-data/table-data.css',['var(--app-danger)','var(--app-success)','var(--app-warning)']],
 ['Explorer semantic focus','src/features/explorer/explorer-polish.css',[':focus-visible','var(--app-primary)']],
 ['Connection errors','src/features/explorer/connection-dialog.css',['var(--app-danger)']],
 ['Query semantic errors','src/features/query/query-execution.css',['var(--app-danger)']],
 ['Shared feedback','src/components/ui/Feedback.tsx',['export function Feedback','export function EmptyState','aria-busy','onRetry']],
 ['Reduced motion','src/styles/feedback.css',['prefers-reduced-motion','hx-spinner-icon']],
 ['Query feedback integration','src/features/query/QueryResultPanel.tsx',['EmptyState','Feedback']],
 ['Procedure feedback integration','src/features/objects/ProcedureWorkspace.tsx',['EmptyState','onRetry']],
 ['Dependency feedback integration','src/features/objects/ObjectDependencies.tsx',['EmptyState']],
 ['Dialog accessibility','src/components/ui/Dialog.tsx',['aria-labelledby','showModal','previousFocus','onCancel']],
 ['Keyboard and high contrast','src/components/ui/controls.css',[':focus-visible','forced-colors','prefers-reduced-motion']],
];
function inspect(root) { return checks.map(([name,file,markers])=>{try {const source=fs.readFileSync(path.join(root,file),'utf8'); const missing=markers.filter(m=>!source.includes(m)); return {name,file,pass:source.trim().length>0&&!missing.length,missing};}catch(e){return {name,file,pass:false,error:e.code||e.message};}}); }
if(process.argv.includes('--self-test')) {const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hex-ui-'));try{assert.equal(inspect(dir).filter(r=>r.pass).length,0);for(const [,file,markers] of checks){const dest=path.join(dir,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,markers.join('\n')||'/* fixture */');}assert.equal(inspect(dir).filter(r=>r.pass).length,checks.length);fs.writeFileSync(path.join(dir,checks[0][1]),'missing import');assert.equal(inspect(dir)[0].pass,false);console.log('3 runner self-tests passed');}finally{fs.rmSync(dir,{recursive:true,force:true});}}else{const results=inspect(process.cwd());for(const r of results)console.log(`${r.pass?'PASS':'FAIL'} ${r.name}${r.pass?'':` — ${r.file}: ${r.error||r.missing.join(', ')||'empty file'}`}`);console.log(`${results.filter(r=>r.pass).length}/${results.length} source checks passed (not runtime tests)`);process.exitCode=results.some(r=>!r.pass)?1:0;}
