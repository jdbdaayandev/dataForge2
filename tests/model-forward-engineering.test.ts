import {describe,it,expect} from 'vitest';
import {newTable} from '../src/features/modeling/model-schema';
import {generateModelSql} from '../src/features/modeling/model-sql';
import type {ForeignKey} from '../src/features/modeling/model-relationships';
function fixture(){const child=newTable('child'),parent=newTable('parent');const tables=[{id:'c',data:child},{id:'p',data:parent}];const data:ForeignKey={name:'fk_parent',childColumn:child.columns[0].id,parentColumn:parent.columns[0].id,onDelete:'RESTRICT',onUpdate:'CASCADE'};return {tables,relations:[{source:'c',target:'p',data}]};}
describe('forward engineering',()=>{
 it('preserves default SQL',()=>{const {tables,relations}=fixture();expect(generateModelSql(tables,relations)).toContain('REFERENCES `parent`');});
 it('qualifies both sides of foreign keys',()=>{const {tables,relations}=fixture();const sql=generateModelSql(tables,relations,{database:'app'});expect(sql).toContain('CREATE TABLE `app`.`child`');expect(sql).toContain('ALTER TABLE `app`.`child`');expect(sql).toContain('REFERENCES `app`.`parent`');expect(sql.indexOf('CREATE TABLE `app`.`parent`')).toBeLessThan(sql.indexOf('ALTER TABLE'));});
 it('exports tables only',()=>{const {tables,relations}=fixture();expect(generateModelSql(tables,relations,{includeForeignKeys:false})).not.toContain('ALTER TABLE');});
 it('rejects invalid database names',()=>{const {tables,relations}=fixture();expect(()=>generateModelSql(tables,relations,{database:'x; DROP DATABASE x'})).toThrow();});
});
