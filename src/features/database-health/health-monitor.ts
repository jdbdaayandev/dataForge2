import { analyzeHealth, createHealthSnapshot, HEALTH_STATUS_SQL, HEALTH_VARIABLES_SQL, type HealthSnapshot, type HealthReport, type MetricRow } from './health-engine';
export type HealthQuery = (connectionId: string, sql: string) => Promise<readonly MetricRow[]>;
export interface HealthSample { readonly snapshot: HealthSnapshot; readonly report: HealthReport }
// Shared within this renderer, including dashboard close/reopen.
const activeConnections = new Set<string>();
export class HealthMonitor {
  private samples: HealthSample[] = [];
  private pending: Promise<HealthSample | undefined> | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  private running = false;
  constructor(private readonly connectionId: string, private readonly query: HealthQuery, private readonly capacity = 360, private readonly clock = Date.now) {
    if (!connectionId.trim() || !Number.isInteger(capacity) || capacity < 2 || capacity > 10000) throw new Error('Invalid monitor configuration');
  }
  history(): readonly HealthSample[] { return this.samples.map(s => ({snapshot: {...s.snapshot}, report: {...s.report, findings: [...s.report.findings]}})); }
  collect(): Promise<HealthSample | undefined> {
    if (this.pending) return this.pending;
    if (activeConnections.has(this.connectionId)) return Promise.reject(new Error('Connection already collecting health metrics'));
    activeConnections.add(this.connectionId);
    const generation = this.generation;
    const work = async () => {
      const status = await this.query(this.connectionId, HEALTH_STATUS_SQL);
      const timestamp = this.clock();
      if (generation !== this.generation) return;
      const variables = await this.query(this.connectionId, HEALTH_VARIABLES_SQL);
      if (generation !== this.generation) return;
      const snapshot = createHealthSnapshot(this.connectionId, timestamp, status, variables);
      const previous = this.samples[this.samples.length - 1]?.snapshot;
      if (previous && snapshot.timestamp <= previous.timestamp) throw new Error('Non-increasing sample timestamp');
      const report = analyzeHealth(snapshot, previous);
      const sample = {snapshot, report: Object.freeze({...report, findings: Object.freeze([...report.findings])})};
      this.samples.push(Object.freeze(sample));
      if (this.samples.length > this.capacity) this.samples.shift();
      return sample;
    };
    this.pending = work().finally(() => { activeConnections.delete(this.connectionId); this.pending = undefined; });
    return this.pending;
  }
  start(intervalMs: number, onSample: (sample: HealthSample) => void, onError: (error: unknown) => void): void {
    if (!Number.isInteger(intervalMs) || intervalMs < 5000 || intervalMs > 3600000) throw new Error('Interval must be 5 seconds to 1 hour');
    if (this.running || this.pending) throw new Error('Monitor already running or collecting');
    this.running = true;
    const generation = ++this.generation;
    const tick = async () => {
      try { const sample = await this.collect(); if (sample && this.running && generation === this.generation) onSample(sample); }
      catch (error) { if (this.running && generation === this.generation) onError(error); }
      finally { if (this.running && generation === this.generation) this.timer = setTimeout(() => { void tick().catch(() => this.stop()); }, intervalMs); }
    };
    void tick().catch(() => this.stop());
  }
  stop(): void { this.running = false; this.generation++; if (this.timer !== undefined) clearTimeout(this.timer); this.timer = undefined; }
}
