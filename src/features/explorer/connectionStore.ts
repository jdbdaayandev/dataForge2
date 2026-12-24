export type Connection = { id: string; name: string; host: string; port: number; username: string };
const key = 'dataforge.connections.v2';
export function loadConnections(): Connection[] {
  try { const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(data) ? data.filter((x): x is Connection => !!x && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.host === 'string' && Number.isInteger(x.port) && typeof x.username === 'string') : []; } catch { return []; }
}
export function saveConnections(items: Connection[]) { localStorage.setItem(key, JSON.stringify(items)); }
