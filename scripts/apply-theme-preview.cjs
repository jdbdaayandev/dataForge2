const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const file=path.join(root,'src/features/settings/Settings.tsx');
const app=path.join(root,'src/App.css');
let s=fs.readFileSync(file,'utf8');
if(!s.includes("import Preview from './ThemePreview';")){
 const start=s.indexOf('function Preview('),end=s.indexOf('function Field(',start);
 if(start<0||end<0)throw Error('Unknown Settings preview structure; no files changed.');
 s="import Preview from './ThemePreview';\n"+s.slice(0,start)+s.slice(end);
 s=s.replace(/^import BrandLogo from [^\n]+\n/m,'').replace(/^import \{palettes\} from [^\n]+\n/m,'').replace(/,\s*type CSSProperties\b/,'');
}
const old=fs.readFileSync(app,'utf8');
const css=old.replace(/^\s*@import\s+["']\.\/styles\/hexora-polish\.css["'];[^\S\r\n]*\r?\n?/gm,'');
for(const [f,v] of [[file,s],[app,css]]){const before=fs.readFileSync(f,'utf8');if(before!==v){if(!fs.existsSync(f+'.preview.bak'))fs.writeFileSync(f+'.preview.bak',before);fs.writeFileSync(f,v);}}
console.log('Theme previews updated. Previous global polish import removed if present.');
const settingsCss=path.join(root,'src/features/settings/settings.css');
const marker='/* Hexora minimalist theme preview grid */';
const before=fs.readFileSync(settingsCss,'utf8');
if(!before.includes(marker)){
 if(!fs.existsSync(settingsCss+'.minimal-preview.bak'))fs.writeFileSync(settingsCss+'.minimal-preview.bak',before);
 fs.writeFileSync(settingsCss,before+'\n'+marker+'\n.df-settings .df-theme-cards { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); }\n');
}
