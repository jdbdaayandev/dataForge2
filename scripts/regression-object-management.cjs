const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const cli = require.resolve('vitest/vitest.mjs', { paths: [root] });
const tests = ['object-identity','view-designer','procedure-designer','function-designer','trigger-designer','event-designer','routine-execution','object-dependencies','object-change-safety'].map(n => `tests/${n}.test.ts`);
const result = spawnSync(process.execPath, [cli, 'run', ...tests], { cwd: root, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
