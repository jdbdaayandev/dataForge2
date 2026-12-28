import {describe,it,expect} from 'vitest';
import {generateEventSql,type EventDraft} from '../src/features/objects/event-designer';
const base:EventDraft={database:'db',name:'job',mode:'EVERY',at:'',interval:'1',unit:'DAY',starts:'',ends:'',preserve:true,enabled:false,body:'SELECT 1'};
describe('event designer',()=>{
 it('defaults to disabled',()=>expect(generateEventSql(base)).toContain('EVERY 1 DAY\nON COMPLETION PRESERVE\nDISABLE'));
 it('supports one-time schedules',()=>expect(generateEventSql({...base,mode:'AT',at:'2027-01-01T12:00'})).toContain("AT '2027-01-01 12:00:00'"));
 it('rejects invalid dates',()=>expect(()=>generateEventSql({...base,mode:'AT',at:'2027-02-30T12:00'})).toThrow());
 it('rejects reversed dates',()=>expect(()=>generateEventSql({...base,starts:'2027-02-01T12:00',ends:'2027-01-01T12:00'})).toThrow());
 it('rejects invalid interval',()=>expect(()=>generateEventSql({...base,interval:'0'})).toThrow());
 it('rejects delimiter commands',()=>expect(()=>generateEventSql({...base,body:'DELIMITER $$'})).toThrow());
});
