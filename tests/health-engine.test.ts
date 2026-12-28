import { describe, expect, it } from 'vitest';
import { createHealthSnapshot, analyzeHealth } from '../src/features/database-health/health-engine';
const rows = (values: Record<string, number>) => Object.entries(values).map(([Variable_name, Value]) => ({Variable_name, Value}));
const snap = (time: number, uptime: number, questions: number, server = 'a') => createHealthSnapshot(server,time,rows({Uptime:uptime,Questions:questions,Threads_connected:95,Innodb_buffer_pool_reads:questions/10,Innodb_buffer_pool_read_requests:questions}),rows({max_connections:100}));
describe('health engine', () => {
  it('calculates interval rates', () => { const r=analyzeHealth(snap(11000,110,200),snap(1000,100,100)); expect(r.questionsPerSecond).toBe(10); expect(r.bufferHitPercent).toBe(90); });
  it('flags connection pressure', () => expect(analyzeHealth(snap(1000,100,100)).findings.length).toBe(1));
  it('rejects restart intervals', () => expect(analyzeHealth(snap(11000,1,200),snap(1000,100,100)).questionsPerSecond).toBeNull());
  it('rejects different servers', () => expect(analyzeHealth(snap(11000,110,200,'b'),snap(1000,100,100)).intervalValid).toBe(false));
  it('rejects counter resets', () => expect(analyzeHealth(snap(11000,110,50),snap(1000,100,100)).questionsPerSecond).toBeNull());
  it('preserves missing metrics', () => expect(analyzeHealth(createHealthSnapshot('a',0,[],[])).connectionUsagePercent).toBeNull());
});
