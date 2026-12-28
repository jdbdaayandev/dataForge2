const {spawnSync}=require('node:child_process');
const r=spawnSync(process.execPath,['node_modules/vitest/vitest.mjs','run','tests/sensitive-engine.test.ts','tests/sensitive-scan.test.ts','tests/sensitive-hardening.test.ts'],{stdio:'inherit'});
if(r.error)console.error(r.error.message);process.exitCode=r.status??1;
