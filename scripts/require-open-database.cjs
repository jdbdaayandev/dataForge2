const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src/features/explorer/Explorer.tsx');
const original = fs.readFileSync(file, 'utf8');
const start = original.indexOf('function SchemaNode(');
const end = original.indexOf('type MenuAction', start);
if (start < 0 || end < 0) throw Error('SchemaNode boundaries not found; no changes made.');
let section = original.slice(start, end);
if (!/\[opened,\s*setOpened\]/.test(section)) throw Error('Database open state not found; no changes made.');
for (const name of ['openBackup', 'openRestore']) {
  const pattern = new RegExp('<button\\b[^>]*?onClick=\\{\\(\\)\\s*=>\\s*\\{[^}]*?\\b'+name+'\\(connectionId,\\s*schema\\.name\\);?\\s*\\}\\}[^>]*>','g');
  const matches = [...section.matchAll(pattern)];
  if (matches.length !== 1) throw Error('Expected one '+name+' menu action; no changes made.');
  const old = matches[0][0];
  let next = old;
  if (!/disabled=\{!opened\}/.test(next)) {
    if (/\bdisabled=/.test(next)) throw Error('Existing disabled condition for '+name+'; no changes made.');
    next = next.replace('<button','<button disabled={!opened}');
  }
  if (!/if\s*\(!opened\)\s*return;/.test(next)) next = next.replace(/onClick=\{\(\)\s*=>\s*\{/, '$&if(!opened)return;');
  section = section.replace(old,next);
}
const updated = original.slice(0,start)+section+original.slice(end);
if (updated !== original) {
  const backup = file+'.open-database.bak';
  if (!fs.existsSync(backup)) fs.writeFileSync(backup,original);
  fs.writeFileSync(file,updated);
}
console.log('Backup and Restore require an open database.');
