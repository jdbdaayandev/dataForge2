const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const config = path.join(root,'src-tauri/tauri.conf.json');
const c = JSON.parse(fs.readFileSync(config,'utf8'));
c.productName='DataForge'; c.version='2.0.0';
c.bundle ??= {}; c.bundle.icon=['icons/32x32.png','icons/128x128.png','icons/128x128@2x.png','icons/icon.icns','icons/icon.ico'];
for(const w of c.app?.windows ?? []) {if(w.label==='main'||!w.label) w.title='DataForge'; if(w.label==='splashscreen'||w.label==='splash') {w.title='DataForge';w.url='splashscreen.html';}}
fs.writeFileSync(config,JSON.stringify(c,null,2)+'\n');
const index=path.join(root,'index.html');let html=fs.readFileSync(index,'utf8');html=html.replace(/<title[^>]*>[\s\S]*?<\/title>/i,'<title>DataForge</title>').replace(/<link\b[^>]*\brel\s*=\s*["'](?:shortcut )?icon["'][^>]*>/gi,'');html=html.replace(/<\/head>/i,'  <link rel="icon" type="image/png" href="/branding/logo-icon.png">\n</head>');fs.writeFileSync(index,html);
console.log('DataForge branding applied. Identifier and capabilities unchanged.');
