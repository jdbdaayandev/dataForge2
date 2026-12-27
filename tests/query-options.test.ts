import {describe,it,expect} from 'vitest';
import {selectSql} from '../src/features/query-builder/query-design';
import {optionSql,emptyOptions,defaultField,fieldKey} from '../src/features/query-builder/query-options';
const tables=[{name:'orders',columns:[{name:'status',type:'varchar',primary:false},{name:'amount',type:'decimal',primary:false}]}];
const selected={orders:['status','amount']};const base=selectSql('db',tables,selected);
describe('query options',()=>{
 it('groups and aggregates',()=>{const o=emptyOptions();o.fields[fieldKey('orders','status')]={...defaultField,group:true};o.fields[fieldKey('orders','amount')]={...defaultField,aggregate:'SUM',alias:'total',having:'100',sort:'DESC'};expect(optionSql(base,'',tables,selected,o)).toContain('GROUP BY `orders`.`status`\nHAVING SUM(`orders`.`amount`) >= 100\nORDER BY SUM(`orders`.`amount`) DESC');});
 it('rejects missing grouping',()=>{const o=emptyOptions();o.fields[fieldKey('orders','amount')]={...defaultField,aggregate:'SUM'};expect(()=>optionSql(base,'',tables,selected,o)).toThrow();});
 it('supports distinct and pagination',()=>{const o={...emptyOptions(),distinct:true,limit:'10',offset:'20'};expect(optionSql(base,'',tables,selected,o)).toContain('LIMIT 10 OFFSET 20;');});
 it('rejects injected limit',()=>expect(()=>optionSql(base,'',tables,selected,{...emptyOptions(),limit:'1; DROP TABLE x'})).toThrow());
});
