const fs=require('node:fs');const path=require('node:path');const root=path.resolve(__dirname,'..','src-tauri/src');
const lib=path.join(root,'lib.rs'),mod=path.join(root,'database/mod.rs');
let a=fs.readFileSync(lib,'utf8'),b=fs.readFileSync(mod,'utf8');const pattern=/tauri::generate_handler!\s*\[([^\]]*)\]/g;
if([...a.matchAll(pattern)].length!==1)throw Error('Expected one command list');
a=a.replace(pattern,(_,s)=>{const list=s.split(',').map(x=>x.trim()).filter(Boolean);if(!list.includes('database::database_batch_import'))list.push('database::database_batch_import');return `tauri::generate_handler![${list.join(', ')}]`;});
if(!/\bmod batch_import\s*;/.test(b))b+='\nmod batch_import;\n';
if(!/fn database_batch_import\s*\(/.test(b))b+='\n#[tauri::command]\npub async fn database_batch_import(app: tauri::AppHandle, input: batch_import::ImportInput) -> Result<batch_import::ImportProgress, String> { batch_import::run(app,input).await }\n';
for(const [p,s] of [[lib,a],[mod,b]]){if(!fs.existsSync(p+'.phase98.bak'))fs.copyFileSync(p,p+'.phase98.bak');fs.writeFileSync(p,s);}console.log('Batch import registered');
