const {spawnSync}=require('node:child_process');
const path=require('node:path');
const result=spawnSync(process.execPath,[path.resolve(__dirname,'../node_modules/vitest/vitest.mjs'),'run','tests/index-engine.test.ts','tests/index-metadata.test.ts','tests/index-hardening.test.ts'],{stdio:'inherit',cwd:path.resolve(__dirname,'..')});
if(result.error) console.error(result.error.message);
process.exitCode=result.status??1;
