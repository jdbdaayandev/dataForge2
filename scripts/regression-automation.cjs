const {spawnSync}=require('node:child_process');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const cli=path.join(root,'node_modules','vitest','vitest.mjs');
const files=['workflow-engine','task-registry','workflow-storage','workflow-scheduler','workflow-conditions','workflow-history','workflow-recovery','workflow-designer','automation-dashboard','workflow-hardening'].map(n=>`tests/${n}.test.ts`);
const result=spawnSync(process.execPath,[cli,'run',...files],{cwd:root,stdio:'inherit'});
if(result.error)console.error(result.error.message);
process.exitCode=result.status??1;
