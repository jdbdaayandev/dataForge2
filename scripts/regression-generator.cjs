const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname,'..');
const tests = ['generator','relational-generator','generator-stream','direct-generation','foreign-keys','logical-relationships','dependent-references','manual-relationships','reference-validation','credential-generator','advanced-credentials','correlated-generator','generator-presets','generator-profiles','profile-transfer'].map(n=>`tests/${n}.test.ts`);
const missing = tests.filter(p=>!fs.existsSync(path.join(root,p)));
if(missing.length){console.error('Missing regression suites:\n'+missing.join('\n'));process.exit(1);}
const bin = path.join(root,'node_modules','vitest','vitest.mjs');
const tsc = path.join(root,'node_modules','typescript','bin','tsc');
for(const p of [bin,tsc])if(!fs.existsSync(p)){console.error('Install project dependencies first: '+p);process.exit(1);}
for(const args of [[tsc,'--noEmit'],[bin,'run',...tests]]){
 const r=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});
 if(r.error||r.status!==0){console.error(r.error||'Regression command failed');process.exit(r.status||1);}
}
console.log('All 15 generator suites and TypeScript check passed. Database acceptance still required.');
