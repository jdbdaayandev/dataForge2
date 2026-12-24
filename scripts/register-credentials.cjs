const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src-tauri/src/lib.rs');
const original = fs.readFileSync(file, 'utf8');
const pattern = /tauri::generate_handler!\s*\[([^\]]*)\]/g;
if ([...original.matchAll(pattern)].length !== 1) throw new Error('Expected one generate_handler! list; no changes made.');
const commands = ['database_credential_save', 'database_credential_exists', 'database_credential_delete'].map(name => `database::${name}`);
const next = original.replace(pattern, (_, entries) => {
  const list = entries.split(',').map(s => s.trim()).filter(Boolean);
  for (const command of commands) if (!list.includes(command)) list.push(command);
  return `tauri::generate_handler![${list.join(', ')}]`;
});
if (next !== original) {
  const backup = file + '.phase33.bak';
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, original);
  fs.writeFileSync(file, next);
}
console.log('Credential commands registered.');
