const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = path.join(root, 'src/App.css');
const layer = path.join(root, 'src/styles/hexora-polish.css');
if (!fs.existsSync(layer)) throw new Error('Missing src/styles/hexora-polish.css');
const old = fs.readFileSync(app, 'utf8');
const marker = '@import "./styles/hexora-polish.css";';
if (!old.includes(marker)) {
  // CSS imports must precede ordinary rules. Preserve existing stylesheet content.
  const charset = old.match(/^\uFEFF?\s*@charset\s+[^;]+;/i);
  const pos = charset ? charset[0].length : old.charCodeAt(0) === 0xfeff ? 1 : 0;
  const backup = app + '.phase1072.bak';
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, old);
  fs.writeFileSync(app, old.slice(0,pos) + '\n' + marker + '\n' + old.slice(pos));
}
console.log('Hexora visual layer registered.');
