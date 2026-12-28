import { describe, it, expect } from 'vitest';
import { analyzeWithMetadata, type AdvisorTable } from '../src/features/sql-advisor/metadata-advisor';
const table: AdvisorTable = {name:'employees',columns:['id','department','status'],indexes:[{name:'idx',columns:['department','status'],visible:true,kind:'BTREE'}]};
const query = (column:string) => `SELECT * FROM employees WHERE ${column} = 1`;
const candidate = (sql:string,t=table) => analyzeWithMetadata(sql,t).findings.some(f=>f.code==='index-candidate');
describe('metadata advisor',()=>{
 it('recognizes leading index',()=>expect(candidate(query('department'))).toBe(false));
 it('suggests reviewing nonleading column',()=>expect(candidate(query('status'))).toBe(true));
 it('ignores invisible index',()=>expect(candidate(query('department'),{...table,indexes:[{...table.indexes[0],visible:false}]})).toBe(true));
 it('rejects ambiguous or complex statements',()=>expect(analyzeWithMetadata(query('status')+' OR id=2',table).metadataApplied).toBe(false));
 it('rejects mismatched metadata',()=>expect(analyzeWithMetadata(query('unknown'),table).metadataApplied).toBe(false));
 it('does not assume table case sensitivity',()=>expect(analyzeWithMetadata('SELECT * FROM Employees WHERE status=1',table).metadataApplied).toBe(false));
});
