const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mod = path.join(root,'src-tauri/src/database/mod.rs');
const lib = path.join(root,'src-tauri/src/lib.rs');
const a = fs.readFileSync(mod,'utf8'), b = fs.readFileSync(lib,'utf8');
const re = /tauri::generate_handler!\s*\[([^\]]*)\]/g;
if ([...b.matchAll(re)].length !== 1) throw Error('Expected exactly one handler list; no changes made');
const cmd = 'database::comparison::comparison_inventory';
const next = b.replace(re, (_,entries) => `tauri::generate_handler![${[...new Set([...entries.split(',').map(x=>x.trim()).filter(Boolean),cmd])].join(', ')}]`);
const m = /^\s*pub\s+mod\s+comparison\s*;/m.test(a) ? a : /^\s*mod\s+comparison\s*;/m.test(a) ? a.replace(/^(\s*)mod\s+comparison\s*;/m,'$1pub mod comparison;') : a+'\npub mod comparison;\n';
for (const [p,old,value] of [[mod,a,m],[lib,b,next]]) { if(old===value)continue; if(!fs.existsSync(p+'.phase111.bak'))fs.writeFileSync(p+'.phase111.bak',old);fs.writeFileSync(p,value); }
console.log('Comparison inventory command registered.');
