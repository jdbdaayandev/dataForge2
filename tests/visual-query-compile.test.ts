import { describe, expect, it } from 'vitest';
import { compileQuery } from '../src/features/query-builder/query-compile';
import { emptyOptions, defaultField, fieldKey } from '../src/features/query-builder/query-options';
import type { Table } from '../src/features/query-builder/query-design';
const users:Table={name:'users',columns:[{name:'id',type:'int',primary:true},{name:'name',type:'varchar',primary:false}]};
const orders:Table={name:'orders',columns:[{name:'user_id',type:'int',primary:false}]};
describe('visual query compiler',()=>{
 it('generates qualified SQL',()=>expect(compileQuery('db',[users],{users:['id']},[],[],emptyOptions()).sql).toContain('`users`.`id`'));
 it('rejects empty designs',()=>expect(compileQuery('db',[],{},[],[],emptyOptions()).valid).toBe(false));
 it('rejects missing columns',()=>expect(compileQuery('db',[users],{users:['missing']},[],[],emptyOptions()).valid).toBe(false));
 it('rejects duplicate tables',()=>expect(compileQuery('db',[users,users],{users:['id']},[],[],emptyOptions()).valid).toBe(false));
 it('rejects disconnected joins',()=>expect(compileQuery('db',[users,orders],{users:['id']},[],[],emptyOptions()).valid).toBe(false));
 it('rejects offset without limit',()=>expect(compileQuery('db',[users],{users:['id']},[],[],{...emptyOptions(),offset:'2'}).valid).toBe(false));
 it('rejects ungrouped columns',()=>expect(compileQuery('db',[users],{users:['id','name']},[],[],{...emptyOptions(),fields:{[fieldKey('users','id')]:{...defaultField,aggregate:'COUNT'}}}).valid).toBe(false));
 it('rejects invalid numeric literals',()=>expect(compileQuery('db',[users],{users:['id']},[],[{id:'1',table:'users',column:'id',operator:'=',connector:'AND',kind:'number',value:'1;DROP',second:''}],emptyOptions()).valid).toBe(false));
});
