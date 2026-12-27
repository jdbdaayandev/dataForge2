import { describe, expect, it } from 'vitest';
import { bytes, total, sum, format, ratio, recommendation, delta, type StorageRow } from '../src/features/administration/storage-metrics';
const row: StorageRow = {schema:'test',name:'sample',engine:'InnoDB',data:'100',indexes:'100',free:'0',rows:'1'};
describe('storage metrics',()=>{
 it('preserves large integer precision',()=>expect(bytes('9007199254740993')).toBe(BigInt('9007199254740993')));
 it('rejects invalid and unknown sizes',()=>{expect(bytes('-1')).toBeNull();expect(bytes(null)).toBeNull();});
 it('propagates unknown totals',()=>{expect(total({...row,data:null})).toBeNull();expect(sum([BigInt(1),null])).toBeNull();});
 it('formats binary units',()=>expect(format(BigInt(1024))).toBe('1.00 KiB'));
 it('handles zero denominator',()=>expect(ratio(BigInt(1),BigInt(0))).toBe('—'));
 it('flags index share at threshold',()=>expect(recommendation(row)).toBe('Review index usage'));
 it('flags reported free space',()=>expect(recommendation({...row,data:'268435456',indexes:'0',free:'67108864'})).toBe('Review reported free space'));
 it('reports signed changes',()=>{expect(delta(BigInt(1),BigInt(2))).toBe('−1 B');expect(delta(BigInt(2),BigInt(1))).toBe('+1 B');expect(delta(null,BigInt(1))).toBe('—');});
});
