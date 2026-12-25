const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..', 'src-tauri/src');
const mod = path.join(root, 'database/mod.rs');
const lib = path.join(root, 'lib.rs');
const a = fs.readFileSync(mod, 'utf8');
const b = fs.readFileSync(lib, 'utf8');
const re = /(?:tauri::)?generate_handler!\s*\[([^\]]*)\]/g;
if ([...b.matchAll(re)].length !== 1) throw Error('Expected one generate_handler list; no files changed.');
const nextA = /\bmod\s+object_management\s*;/.test(a) ? a : a + '\npub mod object_management;\n';
const nextB = b.replace(re, (whole, body) => {
    const missing = ['database_procedure_parameters','database_procedure_call'].filter(n => !new RegExp('\\b'+n+'\\b').test(body));
    if (!missing.length) return whole;
    const trimmed = body.trimEnd();
    return whole.slice(0, whole.indexOf('[')+1) + trimmed + (trimmed && !trimmed.endsWith(',') ? ',' : '') + '\n' + missing.map(n=>'        database::object_management::'+n+',').join('\n') + '\n    ]';
});
for (const [file, old, next] of [[mod,a,nextA],[lib,b,nextB]]) if (old !== next) { if (!fs.existsSync(file+'.phase124.bak')) fs.writeFileSync(file+'.phase124.bak',old); fs.writeFileSync(file,next); }
console.log('Procedure execution commands registered.');
