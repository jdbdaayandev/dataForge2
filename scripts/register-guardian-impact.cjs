const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src-tauri/src/lib.rs');
const original = fs.readFileSync(file, 'utf8');
let next = original;
if (!/^\s*(?:pub\s+)?mod guardian\s*;/m.test(next)) next += '\nmod guardian;\n';
const pattern = /((?:tauri::)?generate_handler!\s*\[)([^\]]*)(\])/g;
const matches = [...next.matchAll(pattern)];
if (matches.length !== 1) throw new Error('Expected exactly one generate_handler! list; no files changed.');
next = next.replace(pattern, (all, start, body, end) => {
  if (/\bguardian::impact::guardian_estimate\b/.test(body)) return all;
  const trimmed = body.trimEnd();
  return start + trimmed + (trimmed.endsWith(',') || !trimmed.trim() ? '' : ',') + '\n        guardian::impact::guardian_estimate,\n    ' + end;
});
if (next !== original) {
  const backup = file + '.phase137.bak';
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, original);
  fs.writeFileSync(file, next);
}
console.log('Guardian impact command registered.');
