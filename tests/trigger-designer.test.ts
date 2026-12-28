import {describe,it,expect} from 'vitest';
import {generateTriggerSql,type TriggerDraft} from '../src/features/objects/trigger-designer';
const draft:TriggerDraft={database:'shop',name:'audit',table:'orders',timing:'AFTER',event:'INSERT',body:'BEGIN\n SET @audit = NEW.id;\nEND;'};
describe('trigger designer',()=>{
 it('generates qualified compound trigger',()=>expect(generateTriggerSql(draft)).toBe('CREATE TRIGGER `shop`.`audit` AFTER INSERT\nON `shop`.`orders` FOR EACH ROW\nBEGIN\n SET @audit = NEW.id;\nEND;'));
 it('supports all timing and event combinations',()=>{for(const timing of ['BEFORE','AFTER'])for(const event of ['INSERT','UPDATE','DELETE'])expect(generateTriggerSql({...draft,timing,event})).toContain(`${timing} ${event}`)});
 it('escapes identifiers',()=>expect(generateTriggerSql({...draft,table:'a`b'})).toContain('`a``b`'));
 it('rejects invalid identifiers',()=>expect(()=>generateTriggerSql({...draft,table:''})).toThrow());
 it('rejects invalid timing and events',()=>{expect(()=>generateTriggerSql({...draft,timing:'INSTEAD OF'})).toThrow();expect(()=>generateTriggerSql({...draft,event:'TRUNCATE'})).toThrow()});
 it('rejects empty bodies and client delimiters',()=>{expect(()=>generateTriggerSql({...draft,body:''})).toThrow();expect(()=>generateTriggerSql({...draft,body:'DELIMITER $$'})).toThrow()});
});
