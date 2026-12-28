import {describe,it,expect} from 'vitest';
import {parseWizardInput} from '../src/features/anonymization/wizard-input';
const p=JSON.stringify({version:1,id:'test',name:'Test',rules:[{table:'t',column:'c',kind:'redact'}],relationships:[]});
const m=JSON.stringify([{id:'t',columns:[{name:'c',nullable:false,protected:false,maxCharacters:20}]}]);
describe('wizard input',()=>{it('accepts text samples',()=>expect(parseWizardInput(p,m,'[{"table":"t","rows":[["test"]]}]').tables[0].id).toBe('t'));it('rejects numeric samples',()=>expect(()=>parseWizardInput(p,m,'[{"table":"t","rows":[[1]]}]')).toThrow());it('rejects missing metadata',()=>expect(()=>parseWizardInput(p,'[]','[]')).toThrow());});
