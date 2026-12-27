import {describe,it,expect} from 'vitest';
import {whereSql,type Filter} from '../src/features/query-builder/query-filters';
const tables=[{name:'users',columns:[{name:'id',type:'int',primary:true}]}];
const f:Filter={id:'1',table:'users',column:'id',operator:'=',connector:'AND',kind:'number',value:'42',second:'50'};
describe('visual filters',()=>{
 it('generates numeric comparisons',()=>expect(whereSql(tables,[f])).toBe('\nWHERE `users`.`id` = 42'));
 it('rejects injected numeric values',()=>expect(()=>whereSql(tables,[{...f,value:'1 OR 1=1'}])).toThrow());
 it('encodes text safely',()=>expect(whereSql(tables,[{...f,kind:'text',value:"a'\\"}])).toContain("X'61275c'"));
 it('supports ranges and lists',()=>{expect(whereSql(tables,[{...f,operator:'BETWEEN'}])).toContain('BETWEEN 42 AND 50');expect(whereSql(tables,[{...f,operator:'IN',value:'1\n2'}])).toContain('IN (1, 2)');});
 it('supports null and grouping',()=>expect(whereSql(tables,[f,{...f,operator:'IS NULL',connector:'OR'}])).toContain('(`users`.`id` = 42 OR `users`.`id` IS NULL)'));
 it('rejects missing columns',()=>expect(()=>whereSql(tables,[{...f,column:'missing'}])).toThrow());
});
