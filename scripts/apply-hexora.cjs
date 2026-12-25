const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const config=path.join(root,'src-tauri/tauri.conf.json');
const index=path.join(root,'index.html');
const pkg=path.join(root,'package.json');
for(const f of [config,index,pkg]) if(!fs.existsSync(f)) throw Error('Run from the Hexora project root: missing '+f);
const c=JSON.parse(fs.readFileSync(config,'utf8'));
const edits=new Map();
const rename=s=>s.replace(/\bDataForge(?:\s+2\b)?\b/gi,m=>m.startsWith('DataForge')?'Hexora':m==='DATAFORGE'?'HEXORA':m);
function stage(f,s){if(fs.readFileSync(f,'utf8')!==s)edits.set(f,s);}
// Preserve identifier, Rust crate, IPC names, storage keys and credential service.
c.productName='Hexora'; c.bundle??={}; c.bundle.icon=['icons/32x32.png','icons/128x128.png','icons/128x128@2x.png','icons/icon.icns','icons/icon.ico'];
for(const w of c.app?.windows??[]){if(!w.label||['main','splash','splashscreen'].includes(w.label))w.title='Hexora';if(['splash','splashscreen'].includes(w.label)){w.url='splashscreen.html';w.width=540;w.height=340;w.resizable=false;w.center=true;}}
stage(config,JSON.stringify(c,null,2)+'\n');
let html=rename(fs.readFileSync(index,'utf8')).replace(/<title[^>]*>[\s\S]*?<\/title>/i,'<title>Hexora</title>').replace(/<link\b[^>]*\brel\s*=\s*["'](?:shortcut )?icon["'][^>]*>/gi,'');
html=html.replace(/<\/head>/i,'<link rel="icon" type="image/png" href="/branding/logo-icon.png">\n</head>');stage(index,html);
function walk(dir){if(!fs.existsSync(dir))return;for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(e.isFile()&&/\.(tsx?|jsx?|css|html)$/.test(e.name)){let s=fs.readFileSync(f,'utf8'); // Exact capitalized display name only; avoid persistent lowercase identifiers.
let t=s.replace(/\bDataForge(?: 2\b)?\b(?![.\-_:])/g,'Hexora').replace(/\/dataforge-logo\.png/g,'/branding/logo-icon.png');
if(e.name==='AboutDataForge.tsx')t=t.replace('A desktop workspace for SQL development and data management.','Precision in Every Query.');stage(f,t);}}}
walk(path.join(root,'src'));
// Keep backups outside source tree; never replace an earlier backup.
const backup=path.join(root,'.hexora-rebrand-backup');
for(const [f,s] of edits){const b=path.join(backup,path.relative(root,f));fs.mkdirSync(path.dirname(b),{recursive:true});if(!fs.existsSync(b))fs.copyFileSync(f,b);fs.writeFileSync(f,s);console.log('Updated '+path.relative(root,f));}
console.log('Hexora branding applied. Existing app identifier, storage keys, IPC and crate retained. Review git diff.');
