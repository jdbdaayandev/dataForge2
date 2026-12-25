const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'src-tauri', 'tauri.conf.json');
const apply = process.argv.includes('--apply');
const original = fs.readFileSync(file, 'utf8');
const config = JSON.parse(original);
const warnings = [];
const warn = s => warnings.push(s);
const security = config.app?.security ?? {};
const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ipc: http://ipc.localhost; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'none'";
if (!security.csp) warn('Production CSP is absent.');
if (security.dangerousDisableAssetCspModification) warn('Asset CSP modification is disabled or partially disabled; review manually.');
if (security.assetProtocol?.enable) warn('Asset protocol enabled; review scope manually.');
for (const w of config.app?.windows ?? []) {
  if (/^https?:/i.test(w.url ?? '')) warn('Remote window URL configured; review before release.');
  if (w.devtools === true) warn('Window explicitly enables devtools.');
}
const caps = path.join(root, 'src-tauri', 'capabilities');
if (fs.existsSync(caps)) for (const name of fs.readdirSync(caps).filter(n => n.endsWith('.json'))) {
  const c = JSON.parse(fs.readFileSync(path.join(caps,name),'utf8'));
  if (c.remote) warn(`${name}: remote capability configured.`);
  if ((c.windows ?? []).some(w => w.includes('*'))) warn(`${name}: wildcard window scope.`);
  for (const p of c.permissions ?? []) {
    const id = typeof p === 'string' ? p : p.identifier ?? '';
    if (/^(shell|fs|http|process|opener):/.test(id)) warn(`${name}: review permission ${id}.`);
  }
}
const inline = [];
for (const dir of [root,path.join(root,'public')]) if (fs.existsSync(dir)) for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(dir,name),'utf8');
  if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>\s*[^<\s]/i.test(html) || /\son[a-z]+\s*=/i.test(html)) inline.push(path.relative(root,path.join(dir,name)));
}
if (inline.length) warn('Inline scripts/handlers require review before strict CSP: '+inline.join(', '));
if (apply) {
  if (security.csp && security.csp !== policy) throw Error('Existing CSP preserved. Review and merge manually.');
  if (inline.length || security.dangerousDisableAssetCspModification) throw Error('Unsafe to apply automatically; resolve CSP compatibility warnings first.');
  config.app ??= {}; config.app.security ??= {};
  config.app.security.csp = policy;
  if (config.app.security.devCsp === undefined) config.app.security.devCsp = null;
  const next = JSON.stringify(config,null,2)+'\n';
  if (next !== original) {
    const backup = file+'.phase149.bak';
    if (!fs.existsSync(backup)) fs.writeFileSync(backup,original,{flag:'wx'});
    fs.writeFileSync(file,next);
  }
  console.log('Production CSP configured. Development CSP preserved. Review release compatibility.');
} else console.log('Audit only; no files modified. Use --apply to configure production CSP.');
for (const w of warnings) console.log('REVIEW: '+w);
console.log('Review Rust IPC authorization, secret handling, signing and release tests separately.');
