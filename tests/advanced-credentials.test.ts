import {describe,it,expect} from 'vitest';
import {generate,validate,TEST_PASSWORD_HASH,type Config} from '../src/features/generator/generator';
const config:Config={table:'users',rows:2,seed:42,fields:[{name:'email',kind:'email',rules:{emailDomain:'company.test',emailFormat:'sequence'}},{name:'password',kind:'bcrypt_test_password',rules:{passwordHash:TEST_PASSWORD_HASH}}]};
describe('advanced credentials',()=>{
 it('uses custom domain and sequence format',()=>expect([...generate(config)]).toEqual([['user1@company.test',TEST_PASSWORD_HASH],['user2@company.test',TEST_PASSWORD_HASH]]));
 it('rejects invalid domains',()=>expect(()=>validate({...config,fields:[{name:'email',kind:'email',rules:{emailDomain:'bad domain'}}]})).toThrow());
 it('rejects plaintext in hash field',()=>expect(()=>validate({...config,fields:[{name:'password',kind:'bcrypt_test_password',rules:{passwordHash:'plain'}}]})).toThrow());
});
