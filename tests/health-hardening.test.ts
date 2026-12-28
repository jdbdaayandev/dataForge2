import { describe, expect, it } from 'vitest';
import { HealthMonitor } from '../src/features/database-health/health-monitor';
import { createHealthSnapshot, analyzeHealth } from '../src/features/database-health/health-engine';
describe('health hardening', () => {
  it('prevents overlap across monitor instances until stopped request settles', async () => {
    let release!: () => void;
    const a = new HealthMonitor('shared', async () => { await new Promise<void>(r => {release=r;}); return []; });
    const b = new HealthMonitor('shared', async () => []);
    const pending = a.collect(); a.stop();
    await expect(b.collect()).rejects.toThrow('already collecting');
    release(); expect(await pending).toBeUndefined();
    expect(await b.collect()).toBeDefined();
  });
  it('rejects non-increasing timestamps without corrupting history', async () => {
    let time=100; const m=new HealthMonitor('clock',async()=>[], 2,()=>time);
    await m.collect(); time=99; await expect(m.collect()).rejects.toThrow();
    expect(m.history()).toHaveLength(1); time=101; await m.collect(); expect(m.history()).toHaveLength(2);
  });
  it('does not derive rates after counter reset', () => {
    const snap=(t:number,u:number,q:number)=>createHealthSnapshot('a',t,[{Variable_name:'Uptime',Value:u},{Variable_name:'Questions',Value:q}],[]);
    expect(analyzeHealth(snap(5000,105,1),snap(0,100,100)).questionsPerSecond).toBeNull();
  });
  it('releases connection lock on failure', async () => {
    const a=new HealthMonitor('failure',async()=>{throw Error('offline');});
    await expect(a.collect()).rejects.toThrow();
    expect(await new HealthMonitor('failure',async()=>[]).collect()).toBeDefined();
  });
});
