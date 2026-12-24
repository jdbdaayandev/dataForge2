const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src-tauri/src/lib.rs');
const original = fs.readFileSync(file, 'utf8');
let next = original;
if (!/^\s*mod database\s*;/m.test(next)) next = 'mod database;\n\n' + next;
if (!next.includes('database::database_capabilities')) {
  const pattern = /tauri::generate_handler!\s*\[([^\]]*)\]/g;
  const matches = [...next.matchAll(pattern)];
  if (matches.length !== 1) throw new Error('Expected exactly one generate_handler! list. No files changed. Register database::database_capabilities manually.');
  next = next.replace(pattern, (_, entries) => `tauri::generate_handler![${entries.trim().replace(/,\s*$/, '')}${entries.trim() ? ', ' : ''}database::database_capabilities]`);
}
if (next !== original) {
  const backup = file + '.phase31.bak';
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, original);
  fs.writeFileSync(file, next);
  console.log('Registered database command. Original lib.rs backed up.');
} else console.log('Database command already registered.');
