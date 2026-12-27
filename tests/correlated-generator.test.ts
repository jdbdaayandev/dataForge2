import {describe,it,expect} from 'vitest';
import {generate,validate,type Config} from '../src/features/generator/generator';
const config:Config={table:'test',rows:20,seed:42,fields:[{name:'age',kind:'age_from_birth'},{name:'birth_date',kind:'date',rules:{start:'1990-01-01',end:'1990-01-01'}},{name:'updated_at',kind:'updated_from_created'},{name:'created_at',kind:'datetime'},{name:'end_date',kind:'end_from_start'},{name:'start_date',kind:'date'},{name:'total_amount',kind:'total_from_quantity'},{name:'quantity',kind:'integer',rules:{min:'3',max:'3'}},{name:'unit_price',kind:'amount',rules:{min:'12.34',max:'12.34'}}]};
describe('correlated generation',()=>{
 it('derives values regardless of column order',()=>{for(const r of generate(config)){expect(r[0]).toBe(new Date().getUTCFullYear()-1990);expect(r[2]).toBe(r[3]);expect(r[4]).toBe(r[5]);expect(r[6]).toBe(37.02);}});
 it('rejects missing source',()=>expect(()=>validate({...config,fields:config.fields.filter(f=>f.name!=='birth_date')})).toThrow());
 it('propagates source null',()=>{const c={...config,fields:config.fields.map(f=>f.name==='birth_date'?{...f,rules:{...f.rules,nullPercent:'100'}}:f)};expect([...generate(c)][0][0]).toBeNull();});
});
