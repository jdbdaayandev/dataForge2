import { describe, expect, it } from 'vitest';
import { buildTableClauses, emptyView } from '../src/features/table-data/table-filter';
import { listChanges, undoChange } from '../src/features/table-data/pending-changes';
import { buildOperations } from '../src/features/table-data/mutation.service';
import { putTableDraft, getTableDraft, discardTableDraft, type TableDraft } from '../src/features/table-data/table-drafts';
import type { QueryResult } from '../src/features/query/query.service';
const text = (value:string) => ({kind:'text' as const,value});
const original: QueryResult = {columns:[{name:'id',dataType:'INT'},{name:'name',dataType:'VARCHAR'}],rows:[[text('1'),text('old')],[text('2'),text('other')]],affectedRows:'0',lastInsertId:'0',elapsedMs:0,truncated:false};
const draft = ():TableDraft => ({original,result:{...original,rows:[[text('1'),text('new')],original.rows[1]]},metadata:{primaryKey:['id'],columns:[{name:'id',dataType:'int',nullable:false,defaultValue:null,extra:'',autoIncrement:false,generated:false},{name:'name',dataType:'varchar',nullable:true,defaultValue:null,extra:'',autoIncrement:false,generated:false}]},changed:new Set(['0:1']),deleted:new Set([1]),inserted:[{name:{kind:'null'}}]});
describe('table data regression',()=>{
 it('groups staged operations and preserves original values',()=>{expect(buildOperations(draft())).toEqual([{kind:'update',key:{id:'1'},values:{name:'new'},original:{name:'old'}},{kind:'delete',key:{id:'2'},original:{id:'2',name:'other'}},{kind:'insert',values:{name:null}}]);});
 it('does not update a deleted row',()=>{const d=draft();d.deleted?.add(0);expect(buildOperations(d).some(o=>o.kind==='update')).toBe(false);});
 it('undoes each change without mutating the original draft',()=>{const d=draft();let next=d;for(const change of listChanges(d)) next=undoChange(next,change);expect(listChanges(next)).toHaveLength(0);expect(next.result.rows).toEqual(original.rows);expect(listChanges(d)).toHaveLength(3);});
 it('clears an empty draft',()=>{const d=draft();putTableDraft('test',d);expect(getTableDraft('test')).toBe(d);putTableDraft('test',{...d,changed:new Set(),deleted:new Set(),inserted:[]});expect(getTableDraft('test')).toBeUndefined();discardTableDraft('test');});
 it('encodes filter text and uses primary key tie breaking',()=>{const result=buildTableClauses({filters:[{column:'name',operator:'eq',value:"' OR 1=1"}],sort:'name',descending:true},draft().metadata,s=>'`'+s+'`');expect(result.where).toContain("X'27204f5220313d31'");expect(result.order).toBe(' ORDER BY `name` DESC, `id` ASC');});
 it('rejects unknown columns',()=>{expect(()=>buildTableClauses({...emptyView(),sort:'unknown'},draft().metadata,s=>s)).toThrow();});
});
