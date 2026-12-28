const {spawnSync}=require('node:child_process');
const r=spawnSync(process.platform==='win32'?'npx.cmd':'npx',['vitest','run','tests/security-engine.test.ts','tests/security-metadata.test.ts','tests/security-hardening.test.ts'],{stdio:'inherit',shell:process.platform==='win32'});
process.exit(r.status ?? 1);
