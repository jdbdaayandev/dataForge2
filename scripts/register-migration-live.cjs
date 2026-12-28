const fs=require('node:fs');
const p='src-tauri/src/lib.rs';let s=fs.readFileSync(p,'utf8');
const mod='mod migration_live;',cmd='migration_live::database_migration_live,';
if(!s.includes(mod))s=mod+'\n'+s;
if(!s.includes(cmd)){const marker='tauri::generate_handler![';if(s.split(marker).length!==2)throw Error('Cannot locate unique command registry');s=s.replace(marker,marker+'\n            '+cmd);}
fs.writeFileSync(p,s);console.log('Migration command registered.');
