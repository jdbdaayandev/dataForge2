import {describe,it,expect} from 'vitest';
import {suggestMappings,reviewMappings} from '../src/features/migration/migration-mapping';
const col=(name:string,extra={})=>({name,dataType:'int',nullable:false,defaultValue:null,extra:'',autoIncrement:false,generated:false,...extra});
describe('migration mapping',()=>{
 it('suggests same names',()=>expect(suggestMappings([col('id')],[col('id')])).toEqual([{source:'id',target:'id'}]));
 it('allows renamed columns',()=>expect(reviewMappings([col('old')],[col('new')],[{source:'old',target:'new'}])).toEqual([]));
 it('flags duplicate targets',()=>expect(reviewMappings([col('a'),col('b')],[col('c')],[{source:'a',target:'c'},{source:'b',target:'c'}])).toContain('Duplicate column mapping.'));
 it('flags required unmapped columns',()=>expect(reviewMappings([col('a')],[col('a'),col('b')],[{source:'a',target:'a'}])).toContain('b: required destination column is unmapped.'));
 it('excludes generated targets',()=>expect(suggestMappings([col('a')],[col('a',{generated:true})])).toEqual([]));
});
