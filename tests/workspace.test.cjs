// Run: node --test tests/workspace.test.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname,'../src/features/workspace/useWorkspace.ts'),'utf8');
const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics.length,0);
const mod = {exports:{}};
// Pure workspace helpers do not call React hooks.
new Function('require','module','exports',compiled.outputText)(id=>{if(id==='react')return {};throw Error(id);},mod,mod.exports);
const {restoreWorkspace,reorderWorkspace}=mod.exports;
const q=(n,connectionId='local')=>({id:`query-${n}`,kind:'query',title:`Query ${n}`,sql:'SELECT 1;',connectionId,database:'test'});
const restore=(value)=>{global.localStorage={getItem:()=>value};return restoreWorkspace(['local']);};
const saved=(tabs,active='home')=>JSON.stringify({version:1,tabs,active});
test('corrupted storage falls back to Home',()=>assert.deepEqual(restore('{'),{tabs:[],active:'home'}));
test('unknown version falls back to Home',()=>assert.deepEqual(restore('{"version":2,"tabs":[]}'),{tabs:[],active:'home'}));
test('restores SQL and active tab',()=>assert.deepEqual(restore(saved([q(1)],'query-1')),{tabs:[q(1)],active:'query-1'}));
test('rejects removed connections and duplicate IDs',()=>assert.deepEqual(restore(saved([q(1),q(1),q(2,'removed')],'query-2')),{tabs:[q(1)],active:'home'}));
test('rejects invalid connection and oversized ID',()=>assert.deepEqual(restore(saved([q(1,123),q(Number.MAX_SAFE_INTEGER)])),{tabs:[],active:'home'}));
test('restores object identity only when valid',()=>{const o={id:'object:'+JSON.stringify(['local','test','Tables','users']),kind:'object',title:'users',connectionId:'local',database:'test',objectKind:'Tables',name:'users'};assert.deepEqual(restore(saved([o,{...o,id:'wrong'}])).tabs,[o]);});
test('reorders without changing active tab or SQL',()=>{const s={tabs:[q(1),q(2),q(3)],active:'query-3'};assert.deepEqual(reorderWorkspace(s,'query-3','query-1',false),{tabs:[q(3),q(1),q(2)],active:'query-3'});assert.equal(s.tabs[0].id,'query-1');});
test('Home cannot be moved or targeted',()=>{const s={tabs:[q(1)],active:'home'};assert.equal(reorderWorkspace(s,'query-1','home',false),s);assert.equal(reorderWorkspace(s,'home','query-1',true),s);});
test('supports moving right',()=>{const s={tabs:[q(1),q(2),q(3)],active:'query-1'};assert.deepEqual(reorderWorkspace(s,'query-1','query-3',true).tabs,[q(2),q(3),q(1)]);});
