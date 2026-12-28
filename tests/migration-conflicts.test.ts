import {describe,it,expect} from 'vitest';
import {streamMigration,type StreamAdapter,type StreamRequest} from '../src/features/migration/migration-stream';
const r:StreamRequest={source:{connectionId:'a',database:'a'},target:{connectionId:'b',database:'b'},sourceTable:'t',targetTable:'t',sourceColumns:['id'],targetColumns:['id'],batchSize:2};
const adapter=():StreamAdapter=>({async verify(){},async *read(){yield ['1'];yield ['2'];},async insert(){throw Error('duplicate');},async close(){}});
describe('migration conflicts',()=>{
 it('stops by default',async()=>expect(await streamMigration(r,adapter())).toMatchObject({status:'failed',uncertainBatch:true,confirmedRows:0}));
 it('requires explicit adapter capability',async()=>expect(await streamMigration({...r,conflictPolicy:'skip-duplicate'},adapter())).toMatchObject({status:'failed',uncertainBatch:false}));
 it('counts verified duplicates separately',async()=>expect(await streamMigration({...r,conflictPolicy:'skip-duplicate'},{...adapter(),async insertSkippingDuplicates(){return {inserted:1,skippedDuplicates:1};}})).toMatchObject({status:'completed',confirmedRows:1,skippedDuplicates:1}));
 it('rejects inconsistent outcomes',async()=>expect(await streamMigration({...r,conflictPolicy:'skip-duplicate'},{...adapter(),async insertSkippingDuplicates(){return {inserted:1,skippedDuplicates:2};}})).toMatchObject({status:'failed',uncertainBatch:true,confirmedRows:0}));
 it('rejects overwrite policy',async()=>await expect(streamMigration({...r,conflictPolicy:'replace' as never},adapter())).rejects.toThrow());
});
