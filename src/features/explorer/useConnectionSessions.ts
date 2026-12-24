import { useEffect, useRef, useState } from 'react';
import { database, databaseCredentials, type ServerCompatibility } from '../../services/database';
import type { Connection } from './connectionStore';
export type Session = { state: 'connecting' | 'connected' | 'disconnecting' | 'disconnected' | 'unavailable'; version?: string; compatibility?: ServerCompatibility };
export function useConnectionSessions() {
    const [sessions, setSessions] = useState<Record<string, Session>>({});
    const locks = useRef(new Set<string>());
    const [error, setError] = useState('');
    const [prompt, setPrompt] = useState<Connection | null>(null);
    const [password, setPassword] = useState('');
    const current = useRef(sessions);
    useEffect(() => { current.current = sessions; }, [sessions]);
    useEffect(() => {
        let stopped = false;
        let running = false;
        const check = async () => {
            if (running || stopped) return;
            running = true;
            try {
                await Promise.all(Object.entries(current.current).filter(([, s]) => s.state === 'connected' || s.state === 'unavailable').map(async ([id]) => {
                    if (locks.current.has(id)) return;
                    locks.current.add(id);
                    try {
                        const snapshot = await database.mysqlSession(id);
                        if (!stopped) setSessions(old => ({ ...old, [id]: { state: snapshot.state, version: snapshot.version ?? undefined, compatibility: snapshot.compatibility ?? undefined } }));
                    } catch {
                        if (!stopped) {
                            setSessions((old) => {
                                const session = old[id];

                                if (!session) {
                                    return old;
                                }

                                return {
                                    ...old,
                                    [id]: {
                                        ...session,
                                        state: "unavailable",
                                    },
                                };
                            });
                        }
                    } finally { locks.current.delete(id); }
                }));
            } finally { running = false; }
        };
        const timer = window.setInterval(() => void check(), 15000);
        return () => { stopped = true; window.clearInterval(timer); };
    }, []);
    const update = (id: string, value: Session) => setSessions(old => ({ ...old, [id]: value }));
    async function connect(item: Connection, entered?: string) {
        if (locks.current.has(item.id)) return;
        locks.current.add(item.id); setError(''); update(item.id, { state: 'connecting' });
        try {
            const status = await database.mysqlPoolStatus(item.id);
            if (status.connected) {
                try { await database.mysqlHealth(item.id); update(item.id, { state: 'connected', version: status.version ?? undefined }); return; }
                catch { await database.disconnectMysql(item.id); }
            }
            const saved = entered === undefined && await databaseCredentials.exists(item.id);
            if (!saved && entered === undefined) { setPassword(''); setPrompt(item); update(item.id, { state: 'disconnected' }); return; }
            const info = await database.connectMysql(item.id, { host: item.host, port: item.port, username: item.username, password: entered ?? '', tlsMode: item.tlsMode ?? 'verifyIdentity', timeoutSeconds: item.timeoutSeconds ?? 10 }, saved);
            update(item.id, { state: 'connected', version: info.version });
        } catch (e) { update(item.id, { state: 'disconnected' }); setError(typeof e === 'string' ? e : 'Unable to connect.'); }
        finally { locks.current.delete(item.id); }
    }
    async function disconnect(id: string) {
        if (locks.current.has(id)) throw new Error('Connection operation in progress.');
        locks.current.add(id); update(id, { state: 'disconnecting' });
        try { await database.disconnectMysql(id); update(id, { state: 'disconnected' }); }
        catch (e) { try { const s = await database.mysqlPoolStatus(id); update(id, { state: s.connected ? 'connected' : 'disconnected', version: s.version ?? undefined }); } catch { update(id, { state: 'disconnected' }); } throw e; }
        finally { locks.current.delete(id); }
    }
    return { sessions, error, setError, prompt, password, setPassword, connect, disconnect, cancelPrompt: () => { setPrompt(null); setPassword(''); }, submitPrompt: () => { if (!prompt) return; const item = prompt, p = password; setPrompt(null); setPassword(''); void connect(item, p); } };
}
