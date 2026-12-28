import {describe,it,expect} from 'vitest';
import {BackupHistoryStore,type BackupHistoryEntry} from '../src/features/backup/backup-history';
const entry:BackupHistoryEntry={jobId:'job',taskId:'task',startedAt:1,finishedAt:2,status:'completed',destination:'/backup.sql',rows:'1',bytes:'20'};
function setup(){let raw:string|null=null;return new BackupHistoryStore({getItem:()=>raw,setItem:(_,v)=>{raw=v;}});}
describe('backup history',()=>{it('persists completed runs',()=>{const s=setup();s.append(entry);expect(s.list()).toEqual([entry]);});it('rejects duplicates',()=>{const s=setup();s.append(entry);expect(()=>s.append(entry)).toThrow();});it('excludes counts for unconfirmed runs',()=>{const s=setup();s.append({...entry,status:'unconfirmed'});expect(s.list()[0].bytes).toBeUndefined();});it('rejects invalid counts',()=>{expect(()=>setup().append({...entry,bytes:'-1'})).toThrow();});});
