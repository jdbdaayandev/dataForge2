import {describe,it,expect} from 'vitest';
import {assertUnchangedDefinition,matchesDropConfirmation} from '../src/features/objects/object-change-safety';
const target={database:'db',name:'p',kind:'procedure' as const};
const original={...target,ddl:'CREATE PROCEDURE p() SELECT 1'};
describe('object change safety',()=>{
 it('accepts unchanged definition',()=>expect(()=>assertUnchangedDefinition(target,original,{...original})).not.toThrow());
 it('rejects drift',()=>expect(()=>assertUnchangedDefinition(target,original,{...original,ddl:'changed'})).toThrow());
 it('rejects wrong target',()=>expect(()=>assertUnchangedDefinition(target,original,{...original,database:'other'})).toThrow());
 it('requires exact name',()=>{expect(matchesDropConfirmation('p','P')).toBe(false);expect(matchesDropConfirmation('p','p')).toBe(true);expect(matchesDropConfirmation('','')).toBe(false)});
});

it('rejects invalid target even when definitions match',()=>{const bad={...original,name:''};expect(()=>assertUnchangedDefinition(bad,bad,bad)).toThrow()});
