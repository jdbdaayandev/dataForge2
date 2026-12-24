import type { MysqlConnectionInput } from '../../services/database';

export type Connection = {
  id: string; name: string; host: string; port: number; username: string;
  tlsMode?: MysqlConnectionInput['tlsMode']; timeoutSeconds?: number;
};
const key = 'dataforge.connections.v2';
function normalize(x: unknown): Connection | null {
  if (!x || typeof x !== 'object') return null;
  const v = x as Partial<Connection>;
  if (typeof v.id !== 'string' || typeof v.name !== 'string' || typeof v.host !== 'string' || typeof v.username !== 'string' || typeof v.port !== 'number' || !Number.isInteger(v.port) || v.port < 1 || v.port > 65535) return null;
  return { id:v.id, name:v.name, host:v.host, port:v.port, username:v.username,
    tlsMode: v.tlsMode === 'disabled' || v.tlsMode === 'required' ? v.tlsMode : 'verifyIdentity',
    timeoutSeconds: typeof v.timeoutSeconds === 'number' && Number.isInteger(v.timeoutSeconds) && v.timeoutSeconds >= 1 && v.timeoutSeconds <= 60 ? v.timeoutSeconds : 10 };
}
export function loadConnections(): Connection[] {
  try { const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(data) ? data.map(normalize).filter((x): x is Connection => x !== null) : []; } catch { return []; }
}
export function saveConnections(items: Connection[]) {
  const safe = items.map(normalize);
  if (safe.some(x => x === null)) throw new Error('Invalid connection profile.');
  localStorage.setItem(key, JSON.stringify(safe));
}
