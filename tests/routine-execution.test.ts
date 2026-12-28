import {describe,it,expect} from 'vitest';
import {routinePreview} from '../src/features/objects/routine-execution';
const p={name:'p',mode:'IN',dataType:'VARCHAR(20)'};
describe('routine preview',()=>{
 it('encodes text safely',()=>expect(routinePreview('db','p','procedure',[p],["a'b"])).toBe("CALL `db`.`p`(CONVERT(X'612762' USING utf8mb4))"));
 it('preserves null',()=>expect(routinePreview('db','f','function',[p],[null])).toBe('SELECT `db`.`f`(NULL)'));
 it('rejects output parameters',()=>expect(()=>routinePreview('db','p','procedure',[{...p,mode:'OUT'}],[''])).toThrow());
 it('rejects mismatched count',()=>expect(()=>routinePreview('db','p','procedure',[p],[])).toThrow());
 it('limits UTF8 bytes',()=>expect(()=>routinePreview('db','p','procedure',[p],['é'.repeat(32769)])).toThrow());
});

it('rejects non-routine kinds at runtime',()=>expect(()=>routinePreview('db','p','view' as never,[],[])).toThrow());
it('rejects non-string values at runtime',()=>expect(()=>routinePreview('db','p','procedure',[p],[123 as never])).toThrow());
