/** Read-only server metrics. Execute only through an authorized connection. */
export const HEALTH_STATUS_SQL = "SHOW GLOBAL STATUS";
export const HEALTH_VARIABLES_SQL = "SHOW GLOBAL VARIABLES WHERE Variable_name IN ('max_connections')";
export type MetricRow = { Variable_name: string; Value: string | number };
export interface HealthSnapshot {
  readonly timestamp: number;
  readonly serverKey: string;
  readonly uptime: number | null;
  readonly connections: number | null;
  readonly maxConnections: number | null;
  readonly runningThreads: number | null;
  readonly questions: number | null;
  readonly abortedConnects: number | null;
  readonly bufferReads: number | null;
  readonly bufferRequests: number | null;
}
function metrics(rows: readonly MetricRow[]) {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row || typeof row.Variable_name !== 'string' || (typeof row.Value !== 'string' && typeof row.Value !== 'number')) continue;
    const raw = String(row.Value).trim();
    const value = Number(raw);
    if (/^\d+$/.test(raw) && Number.isSafeInteger(value)) map.set(row.Variable_name.toLowerCase(), value);
  }
  return (name: string): number | null => map.get(name) ?? null;
}
export function createHealthSnapshot(serverKey: string, timestamp: number, status: readonly MetricRow[], variables: readonly MetricRow[]): HealthSnapshot {
  if (!serverKey.trim() || !Number.isSafeInteger(timestamp) || timestamp < 0) throw new Error('Invalid snapshot identity or timestamp');
  const s = metrics(status), v = metrics(variables);
  return Object.freeze({serverKey, timestamp, uptime:s('uptime'), connections:s('threads_connected'), maxConnections:v('max_connections'), runningThreads:s('threads_running'), questions:s('questions'), abortedConnects:s('aborted_connects'), bufferReads:s('innodb_buffer_pool_reads'), bufferRequests:s('innodb_buffer_pool_read_requests')});
}
export interface HealthReport {
  connectionUsagePercent: number | null;
  questionsPerSecond: number | null;
  abortedConnectsPerSecond: number | null;
  bufferHitPercent: number | null;
  intervalValid: boolean;
  findings: readonly string[];
}
export function analyzeHealth(current: HealthSnapshot, previous?: HealthSnapshot): HealthReport {
  const seconds = previous ? (current.timestamp - previous.timestamp) / 1000 : 0;
  const valid = !!previous && current.serverKey === previous.serverKey && seconds > 0 && current.uptime !== null && previous.uptime !== null && current.uptime >= previous.uptime && Math.abs(current.uptime - previous.uptime - seconds) <= 3;
  const delta = (key: 'questions' | 'abortedConnects' | 'bufferReads' | 'bufferRequests') => {
    const a = current[key], b = previous?.[key];
    return valid && a !== null && b != null && a >= b ? a-b : null;
  };
  const q = delta('questions'), aborted = delta('abortedConnects'), reads = delta('bufferReads'), requests = delta('bufferRequests');
  const usage = current.connections !== null && current.maxConnections !== null && current.maxConnections > 0 ? current.connections / current.maxConnections * 100 : null;
  const hit = reads !== null && requests !== null && requests > 0 && reads <= requests ? (1 - reads / requests) * 100 : null;
  const findings = healthRecommendations(usage, aborted, hit);
  return {connectionUsagePercent:usage, questionsPerSecond:q === null ? null : q/seconds, abortedConnectsPerSecond:aborted === null ? null : aborted/seconds, bufferHitPercent:hit, intervalValid:valid, findings};
}

export function healthRecommendations(usage: number | null, aborted: number | null, hit: number | null): readonly string[] {
  const findings: string[] = [];
  if (usage !== null && usage >= 90) findings.push('Connection usage is at least 90%; review connection demand and pooling.');
  else if (usage !== null && usage >= 75) findings.push('Connection usage is at least 75%; monitor available capacity.');
  if (aborted !== null && aborted > 0) findings.push('Aborted connection attempts increased; review connection logs.');
  if (hit !== null && hit < 95) findings.push('Interval buffer hit ratio is below 95%; review workload and buffer configuration.');
  return findings;
}
