import {describe,it,expect} from 'vitest';
import {generateFunctionSql,type FunctionDraft} from '../src/features/objects/function-designer';
const draft:FunctionDraft={database:'shop',name:'total',parameters:[{name:'amount',type:'DECIMAL(10,2)'}],returnType:'DECIMAL(10,2)',security:'INVOKER',access:'NO SQL',deterministic:true,body:'RETURN amount * 2',comment:''};
describe('function designer',()=>{
 it('generates function with return type and input parameters',()=>expect(generateFunctionSql(draft)).toContain('CREATE FUNCTION `shop`.`total`(`amount` DECIMAL(10,2)) RETURNS DECIMAL(10,2)'));
 it('rejects invalid return type',()=>expect(()=>generateFunctionSql({...draft,returnType:'INT; DROP TABLE x'})).toThrow());
 it('rejects duplicate parameters',()=>expect(()=>generateFunctionSql({...draft,parameters:[...draft.parameters,{name:'AMOUNT',type:'INT'}]})).toThrow());
 it('rejects client delimiters',()=>expect(()=>generateFunctionSql({...draft,body:'BEGIN\nDELIMITER $$\nEND'})).toThrow());
 it('rejects invalid security',()=>expect(()=>generateFunctionSql({...draft,security:'OTHER'})).toThrow());
});
