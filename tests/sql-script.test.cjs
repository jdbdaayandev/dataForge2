const test = require('node:test'); const assert = require('node:assert/strict');
const ts = require('typescript'); const fs = require('node:fs');
const mod = {exports:{}}; new Function('exports','module',ts.transpileModule(fs.readFileSync('src/features/query/sql-script.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports,mod);
const {splitSqlScript:s}=mod.exports;
test('splits and maps lines',()=>assert.deepEqual(s('SELECT 1;\n SELECT 2;'),[{sql:'SELECT 1',line:1},{sql:'SELECT 2',line:2}]));
test('rejects embedded semicolon',()=>assert.throws(()=>s("SELECT 'a;b'; SELECT 2")));
test('rejects session commands',()=>assert.throws(()=>s('START TRANSACTION; SELECT 1')));
test('rejects incomplete quote',()=>assert.throws(()=>s("SELECT 'a")));
test('caps statements',()=>assert.throws(()=>s('SELECT 1;'.repeat(11))));
