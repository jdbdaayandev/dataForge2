import {describe,it,expect} from 'vitest';
import {generate,sqlBatches,validate,type Config} from '../src/features/generator/generator';
const c:Config={table:'test_users',rows:501,seed:42,fields:[{name:'id',kind:'sequence'},{name:'email',kind:'email'}]};
describe('synthetic generator',()=>{it('repeats a seed',()=>expect([...generate(c)]).toEqual([...generate(c)]));it('generates unique emails',()=>expect(new Set([...generate(c)].map(r=>r[1])).size).toBe(501));it('batches rows',()=>expect([...sqlBatches(c)]).toHaveLength(2));it('rejects invalid identifiers',()=>expect(()=>validate({...c,table:'bad;drop'})).toThrow());it('rejects duplicate columns',()=>expect(()=>validate({...c,fields:[{name:'id',kind:'sequence'},{name:'ID',kind:'text'}]})).toThrow());});
