// Run the model designer suites using the project's installed Vitest.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const suites = ['column-attributes','composite-keys','forward-engineering','indexes','migration','reverse-advanced','safe-sync','schema-comparison'];
const cli = path.join(root, 'node_modules', 'vitest', 'vitest.mjs');
const result = spawnSync(process.execPath, [cli, 'run', ...suites.map(s => `tests/model-${s}.test.ts`)], { cwd: root, stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
