const fs = require('node:fs');
const path = require('node:path');
const base = path.join('src-tauri','src','database');
const targets = {
  'comparison.rs': ['Synchronization', ['comparison_sync_create','comparison_sync_data']],
  'xlsx_export.rs': ['AdvancedTransfer', ['export']],
  'text_export.rs': ['AdvancedTransfer', ['export']],
  'batch_import.rs': ['AdvancedTransfer', ['run']],
  'stream_import.rs': ['AdvancedTransfer', ['run']],
};
const updates = [];
for (const [file,[feature,names]] of Object.entries(targets)) {
  const p = path.join(base,file);
  const original = fs.readFileSync(p,'utf8');
  let source = original;
  for (const name of names) {
    const re = new RegExp(`(pub\\s+async\\s+fn\\s+${name}\\s*\\([^{}]*?\\)\\s*->\\s*[^{}]+\\{)`, 'g');
    const matches = [...source.matchAll(re)];
    if (matches.length !== 1) throw new Error(`Expected unique function ${file}:${name}`);
    const m = matches[0];
    const guard = `crate::licensing::require(crate::licensing::Feature::${feature}).await?;`;
    const end = m.index + m[0].length;
    if (source.slice(end).trimStart().startsWith(guard)) continue;
    source = source.slice(0,end) + '\n    ' + guard + '\n' + source.slice(end);
  }
  if (source !== original) updates.push([p,original,source]);
}
for (const [p,original,source] of updates) {
  const backup = p+'.phase147.bak';
  if (!fs.existsSync(backup)) fs.writeFileSync(backup,original,{flag:'wx'});
  fs.writeFileSync(p,source);
}
console.log(`Entitlements registered (${updates.length} files changed)`);
