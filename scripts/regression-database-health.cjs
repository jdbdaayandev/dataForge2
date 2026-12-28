const { spawnSync } = require('node:child_process');
const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs','run','tests/health-engine.test.ts','tests/health-monitor.test.ts','tests/health-hardening.test.ts'], {stdio:'inherit'});
if (result.error) console.error(result.error);
process.exitCode = result.status ?? 1;
