const fs=require('node:fs');const path=require('node:path');const root=path.resolve(__dirname,'..','src-tauri/src');
const lib=path.join(root,'lib.rs'),mod=path.join(root,'database/mod.rs');
let a=fs.readFileSync(lib,'utf8'),b=fs.readFileSync(mod,'utf8');const pattern=/tauri::generate_handler!\s*\[([^\]]*)\]/g;
if([...a.matchAll(pattern)].length!==1)throw Error('Expected one command list');
a=a.replace(pattern,(_,s)=>{const list=s.split(',').map(x=>x.trim()).filter(Boolean);if(!list.includes('database::database_text_export'))list.push('database::database_text_export');return `tauri::generate_handler![${list.join(', ')}]`;});
if(!/\bmod text_export\s*;/.test(b))b+='\nmod text_export;\n';
if(!/fn database_text_export\s*\(/.test(b))b+='\n#[tauri::command]\npub async fn database_text_export(app: tauri::AppHandle, input: text_export::TextInput) -> Result<text_export::TextProgress, String> { text_export::export(app,input).await }\n';
for(const [p,s] of [[lib,a],[mod,b]]){if(!fs.existsSync(p+'.phase95.bak'))fs.copyFileSync(p,p+'.phase95.bak');fs.writeFileSync(p,s);}console.log('JSON/SQL export registered');
