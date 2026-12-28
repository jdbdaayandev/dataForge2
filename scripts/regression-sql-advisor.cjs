const {spawnSync} = require('node:child_process');
const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs','run','tests/sql-advisor.test.ts','tests/metadata-advisor.test.ts','tests/advisor-hardening.test.ts'], {stdio:'inherit'});
if(result.error) console.error(result.error);
process.exitCode = result.status ?? 1;
