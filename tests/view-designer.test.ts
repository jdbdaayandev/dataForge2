import {describe,it,expect} from 'vitest';
import {generateViewSql,type ViewDraft} from '../src/features/objects/view-designer';
const draft:ViewDraft={database:'db',name:'v',select:'SELECT 1;',algorithm:'UNDEFINED',security:'INVOKER',checkOption:'NONE',mode:'CREATE'};
describe('view designer',()=>{
 it('generates qualified create',()=>expect(generateViewSql(draft)).toBe('CREATE ALGORITHM = UNDEFINED\nSQL SECURITY INVOKER\nVIEW `db`.`v` AS\nSELECT 1;'));
 it('supports alter and check option',()=>expect(generateViewSql({...draft,mode:'ALTER',checkOption:'LOCAL'})).toContain('WITH LOCAL CHECK OPTION;'));
 it('escapes identifiers',()=>expect(generateViewSql({...draft,name:'a`b'})).toContain('`a``b`'));
 it('rejects multiple statements',()=>expect(()=>generateViewSql({...draft,select:'SELECT 1; DROP TABLE t'})).toThrow());
 it('rejects incompatible options',()=>expect(()=>generateViewSql({...draft,algorithm:'TEMPTABLE',checkOption:'LOCAL'})).toThrow());
 it('rejects invalid enum',()=>expect(()=>generateViewSql({...draft,security:'bad'})).toThrow());
});
