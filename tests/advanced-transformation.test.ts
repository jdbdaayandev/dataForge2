import {describe,it,expect} from 'vitest';
import {compileTransformations} from '../src/features/transfer/advanced-transformation';
describe('advanced transformations',()=>{
 it('applies ordered rules without mutating input',()=>{const row=['  Alice  '];expect(compileTransformations(['name'],[{column:'name',steps:[{kind:'trim'},{kind:'uppercase'}]}])(row)).toEqual(['ALICE']);expect(row).toEqual(['  Alice  ']);});
 it('handles null and empty values explicitly',()=>expect(compileTransformations(['a'],[{column:'a',steps:[{kind:'empty-to-null'},{kind:'default-null',value:'unknown'}]}])([''])).toEqual(['unknown']));
 it('preserves integer precision',()=>expect(compileTransformations(['id'],[{column:'id',steps:[{kind:'integer'}]}])(['18446744073709551615'])).toEqual(['18446744073709551615']));
 it('rejects invalid decimals',()=>expect(()=>compileTransformations(['a'],[{column:'a',steps:[{kind:'decimal'}]}])(['1e3'])).toThrow());
 it('replaces exact values only',()=>expect(compileTransformations(['a'],[{column:'a',steps:[{kind:'replace',from:'x',to:'y'}]}])(['xx'])).toEqual(['xx']));
 it('rejects unknown columns',()=>expect(()=>compileTransformations(['a'],[{column:'b',steps:[]}])).toThrow());
 it('rejects wrong row width',()=>expect(()=>compileTransformations(['a'],[])([])).toThrow());
});
