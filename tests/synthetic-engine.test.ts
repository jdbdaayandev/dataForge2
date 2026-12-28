import {describe,it,expect} from 'vitest';
import {compileSyntheticReplacement} from '../src/features/anonymization/synthetic-engine';
const col={name:'email',nullable:true,protected:false,maxCharacters:100};
describe('synthetic replacement',()=>{
 it('uses reserved email domain and preserves input',()=>{const row=['real@example.com'];const f=compileSyntheticReplacement([col],[{column:'email',kind:'email'}]);expect(f(row)[0]).toMatch(/^test-[a-f0-9]{16}@example\.test$/);expect(row[0]).toBe('real@example.com');});
 it('preserves null',()=>expect(compileSyntheticReplacement([col],[{column:'email',kind:'email'}])([null])).toEqual([null]));
 it('rejects protected columns',()=>expect(()=>compileSyntheticReplacement([{...col,protected:true}],[{column:'email',kind:'email'}])).toThrow());
 it('rejects insufficient capacity',()=>expect(()=>compileSyntheticReplacement([{...col,maxCharacters:5}],[{column:'email',kind:'email'}])).toThrow());
 it('rejects duplicate rules',()=>expect(()=>compileSyntheticReplacement([col,col],[{column:'email',kind:'email'}])).toThrow());
 it('rejects unchanged synthetic value',()=>expect(()=>compileSyntheticReplacement([col],[{column:'email',kind:'phone'}])(['09XX-XXX-XXXX'])).toThrow());
});
