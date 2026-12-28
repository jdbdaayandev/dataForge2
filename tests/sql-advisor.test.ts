import { describe,it,expect } from 'vitest';
import { analyzeSql } from '../src/features/sql-advisor/sql-advisor';
const codes=(s:string)=>analyzeSql(s).findings.map(f=>f.code);
describe('offline SQL advisor',()=>{
 it('flags wildcard and unbounded reads',()=>expect(codes('SELECT * FROM users')).toEqual(['select-star','unbounded-select']));
 it('ignores count wildcard and quoted keywords',()=>expect(codes("SELECT COUNT(*), 'WHERE LIMIT' FROM users LIMIT 1")).toEqual([]));
 it('detects missing outer WHERE',()=>expect(codes('UPDATE t SET x=(SELECT x FROM b WHERE id=1)')).toContain('missing-where'));
 it('detects random sorting',()=>expect(codes('SELECT id FROM t ORDER BY RAND() LIMIT 10')).toContain('random-sort'));
 it('rejects executable comments and multiple statements',()=>{for(const s of ['SELECT 1; DELETE FROM t','SELECT /*! 1 */ 2','SELECT (1'])expect(analyzeSql(s).supported).toBe(false);});
 it('ignores ordinary comments',()=>expect(codes('DELETE FROM t /* WHERE id=1 */')).toContain('missing-where'));
});
