import { describe, expect, it } from 'vitest';
import { HealthMonitor } from '../src/features/database-health/health-monitor';
import { HEALTH_STATUS_SQL } from '../src/features/database-health/health-engine';
describe('health monitor', () => {
  it('coalesces concurrent collection and bounds history', async () => {
    let calls = 0; let time = 0;
    const m = new HealthMonitor('a', async (_, sql) => { calls++; return sql === HEALTH_STATUS_SQL ? [{Variable_name:'Uptime',Value:100+time/1000}] : []; }, 2, () => time);
    await Promise.all([m.collect(),m.collect()]); expect(calls).toBe(2);
    time += 5000; await m.collect(); time += 5000; await m.collect(); expect(m.history()).toHaveLength(2);
  });
  it('discards stopped collection', async () => { const m = new HealthMonitor('a',async () => []); const p=m.collect(); m.stop(); expect(await p).toBeUndefined(); expect(m.history()).toHaveLength(0); });
  it('rejects aggressive polling', () => { const m=new HealthMonitor('a',async()=>[]); expect(()=>m.start(100,()=>{},()=>{})).toThrow(); });
  it('allows retry after failure', async () => { let fail=true; const m=new HealthMonitor('a',async()=>{if(fail) throw Error('offline'); return [];}); await expect(m.collect()).rejects.toThrow(); fail=false; await m.collect(); expect(m.history()).toHaveLength(1); });
});
