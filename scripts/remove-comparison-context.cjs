const fs=require('node:fs');
const path=require('node:path');
const file=path.resolve(__dirname,'../src/features/explorer/Explorer.tsx');
const source=fs.readFileSync(file,'utf8');
let removed=0;
const next=source.replace(/<button\b(?:(?!<button\b|<\/button>)[\s\S])*<\/button>/g, button=>{
  if (!/\b(?:Structure Comparison|Data Synchronization)\b/.test(button)) return button;
  if (!/\b(?:openComparison|openDataSynchronization|openDataSync)\s*\(/.test(button)) return button;
  removed++; return '';
});
if (/\b(?:Structure Comparison|Data Synchronization)\b/.test(next)) throw Error('Unexpected remaining comparison label in Explorer.tsx. No changes made; inspect the file.');
if (removed) {
  const backup=file+'.context-only.bak';
  if(!fs.existsSync(backup)) fs.writeFileSync(backup,source);
  fs.writeFileSync(file,next);
}
console.log(`Removed ${removed} comparison context menu button(s). Database menu and handlers unchanged.`);
