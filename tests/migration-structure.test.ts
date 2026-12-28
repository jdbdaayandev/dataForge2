import {describe,it,expect} from 'vitest';
import {planStructure} from '../src/features/migration/migration-structure';
import type {MigrationPlan} from '../src/features/migration/migration-plan';
const plan:MigrationPlan={source:{connectionId:'a',database:'src'},target:{connectionId:'b',database:'dst'},mode:'both',tables:['t'],executable:false};
const d={table:'t',status:'Source only',sourceDdl:'CREATE TABLE `t` (`id` INT, PRIMARY KEY (`id`)) ENGINE=InnoDB',targetDdl:null};
describe('structure preview',()=>{
 it('qualifies target',()=>expect(planStructure(plan,[d])[0].sql).toContain('CREATE TABLE `dst`.`t`'));
 it('skips existing',()=>expect(planStructure(plan,[{...d,targetDdl:'existing'}])[0].status).toBe('skip'));
 it('blocks foreign keys',()=>expect(planStructure(plan,[{...d,sourceDdl:'CREATE TABLE `t` (id INT REFERENCES p(id))'}])[0].status).toBe('review'));
 it('blocks multiple statements',()=>expect(planStructure(plan,[{...d,sourceDdl:d.sourceDdl+'; DROP TABLE t'}])[0].status).toBe('review'));
 it('ignores data mode',()=>expect(planStructure({...plan,mode:'data'},[d])).toEqual([]));
 it('blocks ambiguous metadata',()=>expect(planStructure(plan,[d,d])[0].status).toBe('review'));
});
