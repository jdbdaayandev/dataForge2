const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../src-tauri/src');
const lib=path.join(root,'lib.rs'),mod=path.join(root,'database/mod.rs');
const a=fs.readFileSync(lib,'utf8'),b=fs.readFileSync(mod,'utf8');
const pattern=/tauri::generate_handler!\s*\[([^\]]*)\]/g;
if([...a.matchAll(pattern)].length!==1||! /\bmod structure_backup\s*;/.test(b))throw Error('Install Phase 10.3 first; expected one command list.');
const command='database::database_backup_pick_destination';
const next=a.replace(pattern,(_,s)=>`tauri::generate_handler![${[...new Set([...s.split(',').map(x=>x.trim()).filter(Boolean),command])].join(', ')}]`);
const nextMod=/fn database_backup_pick_destination\s*\(/.test(b)?b:b+'\n#[tauri::command]\npub async fn database_backup_pick_destination(compressed:bool)->Result<Option<String>,String>{structure_backup::pick_destination(compressed).await}\n';
for(const [p,old,s] of [[lib,a,next],[mod,b,nextMod]])if(old!==s){if(!fs.existsSync(p+'.phase106.bak'))fs.writeFileSync(p+'.phase106.bak',old);fs.writeFileSync(p,s);}
console.log('Backup destination picker registered.');
