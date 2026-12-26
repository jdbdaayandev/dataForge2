const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const limits = [1000,10000,100000];
function summarize(samples) {
  if (!Array.isArray(samples) || !samples.length || samples.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0)) throw Error('Expected nonnegative numeric samples in milliseconds');
  const a=[...samples].sort((a,b)=>a-b), n=a.length;
  return {samples:n, median:n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2, p95:a[Math.ceil(n*.95)-1], min:a[0], max:a[n-1]};
}
function report(data, baseline={}) {
  const results={};
  for(const [key,samples] of Object.entries(data)) {
    if(!Array.isArray(samples)||!samples.length) continue;
    const stats=summarize(samples), ref=baseline[key];
    results[key]={...stats, baselineMs:ref??null, changePercent:ref>0?(stats.median/ref-1)*100:null, status:samples.length<5?'INSUFFICIENT':ref>0&&stats.median>ref*1.2?'REVIEW':ref>0?'PASS':'RECORDED'};
  }
  return results;
}
if(process.argv.includes('--self-test')) {
  assert.equal(summarize([5,1,3,2,4]).median,3);
  assert.equal(summarize([1,2]).median,1.5);
  assert.equal(summarize([1,2,3,4,5]).p95,5);
  assert.throws(()=>summarize([-1]));
  assert.equal(report({q:[130,130,130,130,130]},{q:100}).q.status,'REVIEW');
  assert.equal(report({q:[1]},{q:100}).q.status,'INSUFFICIENT');
  console.log('6 benchmark tests passed');
} else {
  const file=process.argv[2];
  if(!file) {console.log('Usage: node scripts/hexora-benchmark.cjs scripts/hexora-benchmark.samples.json'); process.exit(1);}
  const input=JSON.parse(fs.readFileSync(file,'utf8'));
  const results=report(input.samples,input.baselineMs);
  console.table(results);
  const output=path.resolve('hexora-benchmark-report.json');
  fs.writeFileSync(output,JSON.stringify({date:new Date().toISOString(),environment:input.environment,results},null,2));
  console.log('Report:',output);
  if(Object.values(results).some(r=>r.status==='REVIEW')) process.exitCode=2;
}
