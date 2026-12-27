import {describe,it,expect} from 'vitest';
import {createPreset,presets} from '../src/features/generator/presets';
import {generate,validate} from '../src/features/generator/generator';
describe('built-in generator presets',()=>{
 for(const p of presets)it(`generates ${p.id}`,()=>{const c=createPreset(p.id,10,42);expect(()=>validate(c)).not.toThrow();expect([...generate(c)]).toHaveLength(10);expect(c.schema).toBeUndefined();});
 it('returns independent rules',()=>{const a=createPreset('inventory');a.fields[3].rules!.min='99';expect(createPreset('inventory').fields[3].rules!.min).toBe('0');});
 it('rejects unknown presets',()=>expect(()=>createPreset('unknown')).toThrow());
 it('preserves rows and seed',()=>expect(createPreset('accounts',12,99)).toMatchObject({rows:12,seed:99}));
});
