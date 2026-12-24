const {test,beforeEach}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const path=require('node:path');
function load(name){const source=fs.readFileSync(path.join(__dirname,'../src/features/query',name+'.ts'),'utf8');const m={exports:{}};new Function('module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);return m.exports;}
const history=load('query-history');const {splitSqlScript}=load('sql-script');
let store;
beforeEach(()=>{store=new Map();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}});});
const entry=i=>({id:String(i),sql:'SELECT '+i,connectionId:'c',database:null,at:i});
test('history newest first and bounded to 100',()=>{for(let i=0;i<105;i++)history.addHistory(entry(i));assert.equal(history.readHistory().length,100);assert.equal(history.readHistory()[0].id,'104');});
test('corrupt history recovers',()=>{store.set('dataforge.query.history.v1','{');assert.deepEqual(history.readHistory(),[]);history.addHistory(entry(1));assert.equal(history.readHistory().length,1);});
test('oversized history does not overwrite previous entries',()=>{history.addHistory(entry(1));assert.throws(()=>history.addHistory({...entry(2),sql:'x'.repeat(20001)}));assert.deepEqual(history.readHistory(),[entry(1)]);});
test('invalid stored entries ignored',()=>{history.saveHistory([null,{},entry(3)]);assert.deepEqual(history.readHistory(),[entry(3)]);});
test('script line offsets',()=>assert.deepEqual(splitSqlScript('SELECT 1;\n\nSELECT 2;'),[{sql:'SELECT 1',line:1},{sql:'SELECT 2',line:3}]));
test('unsafe shared-session scripts rejected',()=>assert.throws(()=>splitSqlScript('START TRANSACTION; SELECT 1;')));
test('script size limit enforced',()=>assert.throws(()=>splitSqlScript('SELECT 1;'.repeat(11))));
test('unsupported quoted semicolon rejected rather than split',()=>assert.throws(()=>splitSqlScript("SELECT 'a;b';")));
