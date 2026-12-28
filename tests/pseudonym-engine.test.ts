import {describe,it,expect} from 'vitest';
import {compilePseudonymization,generatePseudonymKey} from '../src/features/anonymization/pseudonym-engine';
const col={name:'email',nullable:true,protected:false,maxCharacters:64};
const rule={column:'email',scope:'people',kind:'email' as const};
const key=new Uint8Array(32).fill(7);
describe('pseudonymization',()=>{
 it('is repeatable across compilers',async()=>{const a=await compilePseudonymization([col],[rule],key);const b=await compilePseudonymization([col],[rule],key);expect(await a(['x'])).toEqual(await b(['x']));});
 it('separates scopes and keys',async()=>{const a=await compilePseudonymization([col],[rule],key);const b=await compilePseudonymization([col],[{...rule,scope:'other'}],key);const c=await compilePseudonymization([col],[rule],new Uint8Array(32).fill(8));expect(await a(['x'])).not.toEqual(await b(['x']));expect(await a(['x'])).not.toEqual(await c(['x']));});
 it('preserves nulls and produces test emails',async()=>{const a=await compilePseudonymization([col],[rule],key);expect(await a([null])).toEqual([null]);expect((await a(['x']))[0]).toMatch(/^[a-f0-9]{32}@example\.test$/);});
 it('rejects unsafe metadata',async()=>{await expect(compilePseudonymization([{...col,protected:true}],[rule],key)).rejects.toThrow();await expect(compilePseudonymization([{...col,maxCharacters:44}],[rule],key)).rejects.toThrow();});
 it('generates 32-byte keys',()=>{expect(generatePseudonymKey()).toHaveLength(32);});
});
