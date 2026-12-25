const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const read = p => fs.readFileSync(p,'utf8');
const root = 'src-tauri/src/';
const licensing = root+'licensing/';
for (const f of ['mod.rs','device.rs','signature.rs','storage.rs','entitlement.rs','clock.rs']) assert(fs.existsSync(licensing+f),`Missing ${f}`);
for (const f of ['LicenseDialog.tsx','licensing.service.ts','license-dialog.css']) assert(fs.existsSync('src/features/licensing/'+f),`Missing ${f}`);
const lib = read(root+'lib.rs');
for (const cmd of ['licensing_status','licensing_device_identity']) {
  if (!lib.includes(cmd)) throw new Error(`Missing registration: ${cmd}`);
}
const targets = {'comparison.rs':['Synchronization',['comparison_sync_create','comparison_sync_data']], 'xlsx_export.rs':['AdvancedTransfer',['export']], 'text_export.rs':['AdvancedTransfer',['export']], 'batch_import.rs':['AdvancedTransfer',['run']], 'stream_import.rs':['AdvancedTransfer',['run']]};
for(const [file,[feature,names]] of Object.entries(targets)) for(const name of names){
 const re=new RegExp(`pub\\s+async\\s+fn\\s+${name}\\s*\\([^{}]*?\\)\\s*->\\s*[^{}]+\\{\\s*crate::licensing::require\\(crate::licensing::Feature::${feature}\\)\\.await\\?;`);
 assert(re.test(read(root+'database/'+file)),`Missing entry guard: ${file}:${name}`);
}
assert(read('src/layouts/MenuBar.tsx').includes('LicenseDialog'),'License dialog not registered');
const config=JSON.parse(read('src-tauri/tauri.conf.json'));
assert(config.app?.security?.csp,'Production CSP missing');
console.log('Static integration checks passed (not a security certification).');
if(process.argv.includes('--test')) {
 for(const [cmd,args,cwd] of [['cargo',['test','licensing'],'src-tauri'],['cargo',['test','--release','licensing'],'src-tauri']]){
 const r=spawnSync(cmd,args,{cwd,stdio:'inherit'}); if(r.error) throw r.error; if(r.status!==0) process.exit(r.status??1);
 }
}
