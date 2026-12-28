const { spawnSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const tests = readdirSync('tests').filter(n => /^(anonymization-.*|masking-engine|sensitive-detector|synthetic-engine|pseudonym-engine|relationship-engine)\.test\.ts$/.test(n));
if (!tests.length) throw new Error('Anonymization tests missing');
const result = spawnSync(process.execPath, [join('node_modules','vitest','vitest.mjs'),'run',...tests.map(n=>join('tests',n))], {stdio:'inherit'});
if(result.error) throw result.error;
process.exitCode = result.status ?? 1;
