const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src-tauri/src/lib.rs');
let source = fs.readFileSync(file, 'utf8');
const anchor = 'tauri::generate_handler![';
if (source.split(anchor).length !== 2) throw Error('Cannot locate unique command registry. No changes written.');
if (!source.includes('mod model_reverse;')) source = 'mod model_reverse;\n' + source;
for (const command of ['model_reverse::database_model_reverse']) {
 if (!source.includes(command)) source = source.replace(anchor, anchor + '\n        ' + command + ',');
}
fs.writeFileSync(file, source);
console.log('Model reverse engineering command registered.');
