const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src-tauri/src/lib.rs');
const original = fs.readFileSync(file, 'utf8');
let next = original;
if (!/^\s*(?:pub\s+)?mod licensing\s*;/m.test(next)) next += '\nmod licensing;\n';
const pattern = /((?:tauri::)?generate_handler!\s*\[)([^\]]*)(\])/g;
const matches = [...next.matchAll(pattern)];
if (matches.length !== 1) throw new Error('Expected exactly one generate_handler! list; no files changed.');
next = next.replace(pattern, (all, start, body, end) => {
  const commands = ['licensing::licensing_status', 'licensing::device::licensing_device_identity'];
  const missing = commands.filter(command => !body.includes(command));
  if (!missing.length) return all;
  const trimmed = body.trimEnd();
  return start + trimmed + (trimmed.endsWith(',') || !trimmed.trim() ? '' : ',') + '\n        ' + missing.join(',\n        ') + ',\n    ' + end;
});
if (next !== original) {
  const backup = file + '.phase142.bak';
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, original);
  fs.writeFileSync(file, next);
}
console.log('Licensing command registered.');
