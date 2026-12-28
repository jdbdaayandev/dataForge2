const {spawnSync}=require('node:child_process');
const files=['schedule','task-store','execution','background','retention','history','recovery','hardening'].map(n=>`tests/backup-${n}.test.ts`);
const result=spawnSync(process.execPath,['node_modules/vitest/vitest.mjs','run',...files],{stdio:'inherit'});
if(result.error)console.error(result.error.message);
process.exitCode=result.status??1;
