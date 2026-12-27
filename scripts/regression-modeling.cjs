const fs=require('node:fs');const path=require('node:path');const root=path.resolve(__dirname,'..');let pass=0,fail=0;
function check(label,ok){console.log(`${ok?'PASS':'FAIL'} ${label}`);ok?pass++:fail++;}
function read(p){try{return fs.readFileSync(path.join(root,p),'utf8')}catch{return ''}}
const base='src/features/modeling/';
for(const f of ['ModelWorkspace.tsx','TableDesigner.tsx','RelationshipDesigner.tsx','ModelSqlPreview.tsx','model-schema.ts','model-relationships.ts','model-layout.ts','model-reverse.ts','model-sql.ts','model-sync.ts','model-file.ts','model-export.ts','model-history.ts','model-workspace.css'])check(f+' present',!!read(base+f));
const w=read(base+'ModelWorkspace.tsx');for(const label of ['Open model','Save model','Generate SQL','Compare model','Reverse engineer','Export diagram','Validate model','Undo','Redo'])check(label+' toolbar marker',w.includes(label));
const css=read(base+'model-workspace.css');for(const marker of ['--app-','fit-content','.react-flow__minimap','.react-flow__controls-button'])check('theme/size marker '+marker,css.includes(marker));
for(const f of ['TableDesigner.tsx','RelationshipDesigner.tsx','ModelSqlPreview.tsx'])check(f+' shared dialog, not workspace size',read(base+f).includes('<Dialog')&&!read(base+f).includes('size="workspace"'));
const lib=read('src-tauri/src/lib.rs');check('reverse module registered',/mod\s+model_reverse\s*;/.test(lib));check('reverse handler registered once',(lib.match(/model_reverse::database_model_reverse\b/g)||[]).length===1);
const rust=read('src-tauri/src/model_reverse.rs');check('main window guard',rust.includes('window.label() != "main"'));check('parameter binding',rust.includes('.bind(&schema)'));check('timeout',rust.includes('Duration::from_secs(30)'));
for(const f of ['model-history.test.ts','model-regression.test.ts'])check(f+' present',!!read('tests/'+f));
console.log(`${pass}/${pass+fail} source checks passed. Not a runtime or security certification.`);if(fail)process.exitCode=1;
