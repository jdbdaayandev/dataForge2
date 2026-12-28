import {describe,it,expect} from 'vitest';
import {analyzeCompatibility} from '../src/features/migration/migration-compatibility';
import type {MigrationPlan} from '../src/features/migration/migration-plan';
const plan:MigrationPlan={source:{connectionId:'a',database:'a'},target:{connectionId:'b',database:'b'},mode:'both',tables:['t'],executable:false};
const d={table:'t',status:'Identical',sourceDdl:'CREATE TABLE t (id INT)',targetDdl:'CREATE TABLE t (id INT)'};
describe('migration compatibility',()=>{
 it('matches exact definitions',()=>expect(analyzeCompatibility(plan,[d])[0].status).toBe('matching'));
 it('reviews differing definitions',()=>expect(analyzeCompatibility(plan,[{...d,targetDdl:'different'}])[0].status).toBe('review'));
 it('blocks missing source',()=>expect(analyzeCompatibility(plan,[])[0].status).toBe('blocked'));
 it('blocks duplicate definitions',()=>expect(analyzeCompatibility(plan,[d,d])[0].status).toBe('blocked'));
 it('requires creation for missing target',()=>expect(analyzeCompatibility(plan,[{...d,status:'Source only',targetDdl:null}])[0].status).toBe('missing'));
 it('blocks missing target in data mode',()=>expect(analyzeCompatibility({...plan,mode:'data'},[{...d,status:'Source only',targetDdl:null}])[0].status).toBe('blocked'));
});
