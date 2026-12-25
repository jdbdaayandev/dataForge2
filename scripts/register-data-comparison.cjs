const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'src-tauri/src/lib.rs');
const source = fs.readFileSync(path.join(root,'src-tauri/src/database/comparison.rs'),'utf8');
const names = ['comparison_inventory','comparison_structure','comparison_details','comparison_sync_create','comparison_data'];
for (const name of names) if (!new RegExp('pub\\s+async\\s+fn\\s+'+name+'\\s*\\(').test(source)) throw Error('Missing Rust function: '+name+'; install Phase 11.6 first.');
const s = fs.readFileSync(file,'utf8');
const re = /(?:tauri::)?generate_handler!\s*\[([^\]]*)\]/g;
if ([...s.matchAll(re)].length !== 1) throw Error('Expected one generate_handler list in lib.rs; no changes made.');
const next = s.replace(re,(whole,body)=>{
 const missing = names.filter(name=>!new RegExp('(?:^|,)\\s*(?:[\\w]+::)*'+name+'\\s*(?:,|$)').test(body));
 if (!missing.length) return whole;
 const trimmed = body.trimEnd();
 const prefix = trimmed && !trimmed.endsWith(',') ? trimmed+',' : trimmed;
 return whole.slice(0,whole.indexOf('[')+1)+prefix+'\n        '+missing.map(name=>'database::comparison::'+name+',').join('\n        ')+'\n    ]';
});
if(next!==s){const backup=file+'.phase116-fix.bak';if(!fs.existsSync(backup))fs.writeFileSync(backup,s);fs.writeFileSync(file,next);}
console.log('All comparison commands registered.');
const layout=path.join(root,'src/layouts/MainLayout.tsx');
const old=fs.readFileSync(layout,'utf8');
if(!old.includes('connectionNames={Object.fromEntries(items.map')){
 const next=old.replace(/<MenuBar\s+/, '<MenuBar connectionNames={Object.fromEntries(items.map(item=>[item.id,item.name]))} ');
 if(next===old)throw Error('MenuBar anchor missing in MainLayout');
 fs.writeFileSync(layout,next);
}
