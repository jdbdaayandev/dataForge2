import {describe,it,expect} from 'vitest';
import {validObjectIdentifier,quoteObjectIdentifier,validateObjectIdentity,verifyObjectDefinition} from '../src/features/objects/object-identity';
const target={database:'demo',name:'report',kind:'view' as const};
describe('object management foundation',()=>{
 it('escapes backticks',()=>expect(quoteObjectIdentifier('a`b')).toBe('`a``b`'));
 it('rejects invalid names',()=>{for(const v of ['', ' ', 'a\n', 'x'.repeat(65)]) expect(validObjectIdentifier(v)).toBe(false);});
 it('accepts supported identity',()=>expect(()=>validateObjectIdentity(target)).not.toThrow());
 it('rejects mismatched definitions',()=>expect(()=>verifyObjectDefinition(target,{...target,name:'other',ddl:'SELECT 1'})).toThrow());
 it('rejects empty definitions',()=>expect(()=>verifyObjectDefinition(target,{...target,ddl:' '})).toThrow());
 it('accepts matching definitions',()=>expect(()=>verifyObjectDefinition(target,{...target,ddl:'SELECT 1'})).not.toThrow());
});
