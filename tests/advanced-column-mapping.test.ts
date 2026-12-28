import {describe,it,expect} from 'vitest';
import {suggestColumnMappings,reviewColumnMappings,type DestinationColumn} from '../src/features/transfer/advanced-column-mapping';
const col=(name:string,flags:Partial<DestinationColumn>={}):DestinationColumn=>({name,nullable:false,hasDefault:false,generated:false,autoIncrement:false,...flags});
describe('advanced column mapping',()=>{
 it('matches names without case sensitivity',()=>expect(suggestColumnMappings(['NAME'],[col('name')]).mappings).toEqual([{source:'NAME',target:'name'}]));
 it('reports required unmapped columns',()=>expect(suggestColumnMappings(['name'],[col('name'),col('email')]).missingRequired).toEqual(['email']));
 it('excludes generated and identity columns',()=>expect(suggestColumnMappings(['id','name','computed'],[col('id',{autoIncrement:true}),col('name'),col('computed',{generated:true})]).mappings).toEqual([{source:'name',target:'name'}]));
 it('permits manual mapping',()=>expect(reviewColumnMappings(['full_name'],[col('name')],[{source:'full_name',target:'name'}]).valid).toBe(true));
 it('rejects ambiguous headers',()=>expect(()=>suggestColumnMappings(['NAME','name'],[col('name')])).toThrow());
 it('rejects duplicate targets',()=>expect(()=>reviewColumnMappings(['a','b'],[col('name')],[{source:'a',target:'name'},{source:'b',target:'name'}])).toThrow());
 it('rejects generated targets',()=>expect(()=>reviewColumnMappings(['a'],[col('name',{generated:true})],[{source:'a',target:'name'}])).toThrow());
 it('allows optional unmapped columns',()=>expect(suggestColumnMappings(['name'],[col('name'),col('note',{nullable:true}),col('status',{hasDefault:true})]).valid).toBe(true));
});
