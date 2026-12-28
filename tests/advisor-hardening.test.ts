import { describe, it, expect } from 'vitest';
import { analyzeSql } from '../src/features/sql-advisor/sql-advisor';
import { analyzeWithMetadata, type AdvisorTable } from '../src/features/sql-advisor/metadata-advisor';
const table: AdvisorTable = {name:'t',columns:['id'],indexes:[]};
describe('advisor hardening', () => {
 it('handles CR-only comment endings', () => expect(analyzeSql('SELECT 1 -- comment\r; DELETE FROM t').supported).toBe(false));
 it('rejects nested semicolons', () => expect(analyzeSql('SELECT (1;2)').supported).toBe(false));
 it('rejects incomplete statements', () => expect(analyzeSql('SELECT;').supported).toBe(false));
 it('rejects oversized input', () => expect(analyzeSql(' '.repeat(250001)).supported).toBe(false));
 it('rejects unknown projected columns', () => expect(analyzeWithMetadata('SELECT unknown FROM t WHERE id=1',table).metadataApplied).toBe(false));
 it('falls back on malformed metadata', () => expect(analyzeWithMetadata('SELECT * FROM t WHERE id=1',null as unknown as AdvisorTable).metadataApplied).toBe(false));
 it('retains valid recommendations', () => expect(analyzeWithMetadata('SELECT id FROM t WHERE id=1',table).findings.some(f=>f.code==='index-candidate')).toBe(true));
});
