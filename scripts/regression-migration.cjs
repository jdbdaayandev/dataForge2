const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const tests=fs.readdirSync('tests').filter(n=>/^migration-.*\.test\.ts$/.test(n)).map(n=>'tests/'+n);
const result=spawnSync(process.execPath,['node_modules/vitest/vitest.mjs','run',...tests],{stdio:'inherit'});
process.exit(result.status??1);
