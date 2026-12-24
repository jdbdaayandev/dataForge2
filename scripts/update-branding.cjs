const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function json(file, update) {
 const p = path.join(root,file); const data=JSON.parse(fs.readFileSync(p,'utf8')); update(data); fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n');
}
json('package.json', p=>{p.version='2.0.0'});
if(fs.existsSync(path.join(root,'package-lock.json'))) json('package-lock.json',p=>{p.version='2.0.0';if(p.packages?.[''])p.packages[''].version='2.0.0'});
json('src-tauri/tauri.conf.json', c=>{
 c.productName='DataForge'; c.version='2.0.0';
 const w=c.app?.windows?.find(w=>w.label==='main') ?? c.app?.windows?.find(w=>!w.label);
 if(!w) throw new Error('Main window not found; inspect tauri.conf.json');
 Object.assign(w,{title:'DataForge',width:1280,height:800,minWidth:1024,minHeight:600,center:true,decorations:false});
});
const cargo=path.join(root,'src-tauri/Cargo.toml');
let s=fs.readFileSync(cargo,'utf8');
s=s.replace(/(\[package\][\s\S]*?^version\s*=\s*)"[^"]*"/m,'$1"2.0.0"');fs.writeFileSync(cargo,s);
for(const file of ['public/splashscreen.html','public/splash.html','splashscreen.html','index.html']){
 const p=path.join(root,file);if(!fs.existsSync(p))continue;
 const html=fs.readFileSync(p,'utf8').replace(/DataForge\s*2\b/gi,'DataForge').replace(/Data\s*<span>Forge<\/span>\s*2\b/gi,'Data<span>Forge</span>').replace(/\b0\.1\.0\b/g,'2.0.0');fs.writeFileSync(p,html);
}
console.log('Branding updated. Existing identifier and startup settings retained.');
