import {describe,it,expect} from 'vitest';
import {readTables,selectSql,quoteIdentifier} from '../src/features/query-builder/query-design';
const tables=readTables({tables:[['users'],['orders']],columns:[['users','id','int','int','NO','PRI'],['users','name','varchar'],['orders','id','int']]});
describe('query design',()=>{
 it('reads primary keys',()=>expect(tables[0].columns[0].primary).toBe(true));
 it('quotes identifiers',()=>expect(quoteIdentifier('a`b')).toBe('`a``b`'));
 it('generates selected columns',()=>expect(selectSql('test',[tables[0]],{users:['name']})).toBe('SELECT\n  `name`\nFROM `test`.`users`;'));
 it('requires explicit selection',()=>expect(selectSql('test',[tables[0]],{})).toMatch(/^--/));
 it('does not generate accidental cross joins',()=>expect(selectSql('test',tables,{})).toMatch(/^--/));
});
