const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const checks=[
 ['Optional recovery','src/features/query/QueryExecutionWorkspace.tsx',s=>s.includes('Execute without backup')&&s.includes('planRecovery')&&!s.includes('I understand this is not a guaranteed rollback')],
 ['No large-row native confirmation','src/features/query/QueryExecutionWorkspace.tsx',s=>!s.includes('Allow up to')&&s.includes('saveResultLimit')],
 ['Guardian regression tests present','src-tauri/src/guardian/mod.rs',s=>['multiple_simple_reads','multiple_reads_with_unsafe_statement','filtered_reads','standalone_sleep'].every(x=>s.includes('fn '+x))],
 ['Adaptive streaming','src-tauri/src/database/query.rs',s=>s.includes('2048')&&s.includes('flush_batch')],
 ['Direct export backend','src-tauri/src/database/query.rs',s=>s.includes('fn direct_export(')&&s.includes('fn direct_export_grammar(')],
 ['Streaming export functions','src/features/query/result-export.ts',s=>s.includes('export async function streamExcel')&&s.includes('export async function streamResult')],
 ['Export custom controls','src/features/query/ResultExportDialog.tsx',s=>s.includes('<Checkbox')&&s.includes('<Radio')&&s.includes('All records from database')],
 ['SQL dump modes','src/features/backup/SqlDumpDialog.tsx',s=>['Structure Only','Structure and Data','Data Only'].every(x=>s.includes(x))],
 ['SQL dump explorer wiring','src/features/explorer/Explorer.tsx',s=>s.includes('DumpSubmenu')&&s.includes('SqlDumpDialog')&&s.includes('openBackup(connectionId,schema,name,mode)')],
 ['Command palette wiring','src/layouts/MainLayout.tsx',s=>s.includes('CommandPalette')&&s.includes('command.palette')],
 ['Active menu hover switching','src/layouts/MenuBar.tsx',s=>s.includes('onPointerEnter')&&s.includes('current === null ? null : menu')],
];
function inspect(root){return checks.map(([name,file,test])=>{try{return {name,pass:!!test(fs.readFileSync(path.join(root,file),'utf8'))};}catch(e){return {name,pass:false,error:e.code||String(e)};}})}
if(process.argv.includes('--self-test')){const os=require('node:os');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hex-reg-'));try{assert.equal(inspect(dir).filter(x=>x.pass).length,0);const file=path.join(dir,checks[0][1]);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,'Execute without backup planRecovery');assert.equal(inspect(dir)[0].pass,true);fs.appendFileSync(file,' I understand this is not a guaranteed rollback');assert.equal(inspect(dir)[0].pass,false);console.log('3 runner self-tests passed');}finally{fs.rmSync(dir,{recursive:true,force:true});}return;}
const root=process.cwd();const results=inspect(root);for(const r of results)console.log(`${r.pass?'PASS':'FAIL'} ${r.name}${r.error?' — '+r.error:''}`);
let failed=results.some(r=>!r.pass);
if(process.argv.includes('--full')){for(const [cmd,args] of [['npm',['run','typecheck']],['cargo',['test','--manifest-path','src-tauri/Cargo.toml']]]){const r=spawnSync(cmd,args,{cwd:root,stdio:'inherit',shell:process.platform==='win32'&&cmd==='npm'});if(r.status!==0){failed=true;console.error(`${cmd} failed`,r.error||r.status);}}}
console.log(`${results.filter(r=>r.pass).length}/${results.length} source checks passed`);process.exitCode=failed?1:0;
