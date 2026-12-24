const fs = require('node:fs');
const path = 'src/App.css';
const start = '/* DataForge compact application menus: start */';
const end = '/* DataForge compact application menus: end */';
const css = `
${start}
.app-shell .menu-bar .menu-dropdown {
  min-width: 150px;
  width: max-content;
  padding: 2px;
  border-radius: 3px;
}
.app-shell .menu-bar .menu-dropdown button {
  box-sizing: border-box;
  display: flex;
  justify-content: flex-start;
  align-items: center;
  width: 100%;
  height: 24px;
  min-height: 24px;
  padding: 0 6px;
  gap: 4px;
  border: 0;
  border-radius: 2px;
  font-size: 11px;
  font-weight: 400;
  line-height: 1.2;
  text-align: left;
  background: transparent;
  box-shadow: none;
}
.app-shell .menu-bar .menu-dropdown button:not(:disabled):hover {
  background: var(--app-secondary);
  filter: none;
}
.app-shell .menu-bar .menu-dropdown button span { width: 14px; flex: 0 0 14px; }
.app-shell .menu-bar .menu-dropdown button svg { width: 12px; height: 12px; }
.app-shell .menu-bar .menu-dropdown kbd { font-size: 10px; padding-left: 10px; }
.app-shell .menu-bar .menu-dropdown kbd:empty { display: none; }
${end}
`;
let source = fs.readFileSync(path, 'utf8');
const a = source.indexOf(start), b = source.indexOf(end);
if (a >= 0 && b >= a) source = source.slice(0, a) + source.slice(b + end.length);
else if (a >= 0 || b >= 0) throw new Error('Incomplete compact menu CSS markers');
fs.writeFileSync(path, source.trimEnd() + '\n' + css);
console.log('Compact application menu styles installed.');
