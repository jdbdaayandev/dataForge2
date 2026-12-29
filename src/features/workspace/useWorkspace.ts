import { readDraftRecovery, saveDraftRecovery } from './draft-recovery';
import { confirmAction } from '../../components/ui/action-dialog';
import { hasTableDraft, discardTableDraft, confirmTableDiscard } from '../table-data/table-drafts';
import { useEffect, useRef, useState } from 'react';

export interface QueryTab {
  id: string;
  kind: 'query';
  title: string;
  sql: string;
  connectionId: string | null;
  database: string | null;
}

export type ObjectKind = 'Tables' | 'Views' | 'Procedures' | 'Functions' | 'Triggers' | 'Events';
export interface ObjectIdentity { connectionId: string; database: string; objectKind: ObjectKind; name: string }
export interface ObjectTab extends ObjectIdentity { id: string; kind: 'object'; title: string }
export type WorkspaceTab = QueryTab | ObjectTab;
interface WorkspaceState { tabs: WorkspaceTab[]; active: string }

const objectKinds = new Set<ObjectKind>(['Tables', 'Views', 'Procedures', 'Functions', 'Triggers', 'Events']);
const objectId = (object: ObjectIdentity) => `object:${JSON.stringify([object.connectionId, object.database, object.objectKind, object.name])}`;




export function restoreWorkspace(connectionIds: readonly string[]): WorkspaceState {
  const empty: WorkspaceState = { tabs: [], active: 'home' };
  try {
    const raw = readDraftRecovery();
    if (!raw) return empty;
    const saved = JSON.parse(raw);
    if (saved?.version !== 1 || !Array.isArray(saved.tabs)) return empty;
    const tabs: WorkspaceTab[] = [];
    const seen = new Set<string>();
    for (const t of saved.tabs) {
      if (!t || typeof t.id !== 'string' || typeof t.title !== 'string' || seen.has(t.id)) continue;
      if (t.connectionId !== null && (typeof t.connectionId !== 'string' || !connectionIds.includes(t.connectionId))) continue;
      if (t.kind === 'query' && /^query-[1-9]\d*$/.test(t.id) && Number.isSafeInteger(Number(t.id.slice(6))) && Number(t.id.slice(6)) < Number.MAX_SAFE_INTEGER - 1 && typeof t.sql === 'string' && (t.database === null || typeof t.database === 'string')) {
        tabs.push({ id: t.id, kind: 'query', title: t.title, sql: t.sql, connectionId: t.connectionId, database: t.database });
      } else if (t.kind === 'object' && typeof t.connectionId === 'string' && typeof t.database === 'string' && t.database.length > 0 && typeof t.name === 'string' && t.name.length > 0 && objectKinds.has(t.objectKind) && t.id === objectId(t)) {
        tabs.push({ id: t.id, kind: 'object', title: t.name, connectionId: t.connectionId, database: t.database, objectKind: t.objectKind, name: t.name });
      } else continue;
      seen.add(t.id);
    }
    return { tabs, active: tabs.some(t => t.id === saved.active) ? saved.active : 'home' };
  } catch { return empty; }
}

export function reorderWorkspace(state: WorkspaceState, source: string, target: string, after: boolean): WorkspaceState {
  if (source === target) return state;
  const tab = state.tabs.find(t => t.id === source);
  if (!tab || !state.tabs.some(t => t.id === target)) return state;
  const tabs = state.tabs.filter(t => t.id !== source);
  const index = tabs.findIndex(t => t.id === target);
  tabs.splice(index + (after ? 1 : 0), 0, tab);
  return { ...state, tabs };
}

export function useWorkspace(connectionIds: readonly string[]) {
  const [state, setState] = useState<WorkspaceState>(() => restoreWorkspace(connectionIds));
  const [persistenceError, setPersistenceError] = useState('');
  const counter = useRef(state.tabs.reduce((max, t) => t.kind === 'query' ? Math.max(max, Number(t.id.slice(6))) : max, 0));
  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(() => {
      void saveDraftRecovery(JSON.stringify({ version: 1, ...state })).then(() => {
        if (current) setPersistenceError('');
      }).catch(() => {
        if (current) setPersistenceError('Secure workspace recovery could not be saved. Keep a separate copy of important SQL drafts.');
      });
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [state]);
  const activate = (id: string) => setState(s => id === 'home' || s.tabs.some(t => t.id === id) ? { ...s, active: id } : s);
  const newQuery = (connectionId: string | null = null, database: string | null = null, sql = "") => {
    // Avoid overflowing numeric identifiers restored from a damaged session.
    if (counter.current >= Number.MAX_SAFE_INTEGER - 1) {
      counter.current = 0;
    }
    do { counter.current++; } while (state.tabs.some(t => t.id === `query-${counter.current}`));
    const n = counter.current;
    const tab: QueryTab = { id: `query-${n}`, kind: 'query', title: `Query ${n}`, sql, connectionId, database };
    setState(s => ({ tabs: [...s.tabs, tab], active: tab.id }));
  };
  const openObject = (object: ObjectIdentity) => {
    const id = objectId(object);
    setState(s => s.tabs.some(t => t.id === id) ? { ...s, active: id } : { tabs: [...s.tabs, { ...object, id, kind: 'object', title: object.name }], active: id });
  };
  const updateSql = (id: string, sql: string) => setState(s => ({ ...s, tabs: s.tabs.map(t => t.id === id && t.kind === "query" ? { ...t, sql } : t) }));
  const updateConnection = (id: string, connectionId: string | null) => setState(s => ({ ...s, tabs: s.tabs.map(t => t.id === id && t.kind === "query" ? { ...t, connectionId, database: null } : t) }));
  const updateDatabase = (id: string, database: string | null) => setState(s => ({ ...s, tabs: s.tabs.map(t => t.id === id && t.kind === "query" ? { ...t, database } : t) }));
  const closeTab = async (id: string) => {
    const tab = state.tabs.find(t => t.id === id);
    if (!tab || (tab.kind === "query" && tab.sql.trim() && !await confirmAction(`Discard unsaved SQL in ${tab.title}?`))) return;
    if (!await confirmTableDiscard([id])) return;
    discardTableDraft(id);
    setState(s => {
      const index = s.tabs.findIndex(t => t.id === id);
      if (index < 0) return s;
      const tabs = s.tabs.filter(t => t.id !== id);
      return { tabs, active: s.active === id ? tabs[index]?.id ?? tabs[index - 1]?.id ?? 'home' : s.active };
    });
  };
  const closeMany = async (keep: string | null) => {
    if (state.tabs.some(t => t.id !== keep && t.kind === "query" && t.sql.trim()) && !await confirmAction('Discard unsaved SQL in the closing tabs?')) return false;
    const ids = state.tabs.filter(t => t.id !== keep).map(t => t.id);
    if (!await confirmTableDiscard(ids)) return false;
    ids.forEach(discardTableDraft);
    setState(s => ({ tabs: s.tabs.filter(t => t.id === keep), active: s.tabs.some(t => t.id === keep) ? keep! : 'home' }));
    return true;
  };
  // Closing a database only closes its object tabs; SQL drafts remain available.
  const closeMatching = (matches: (tab: WorkspaceTab) => boolean) => setState(s => {
    const tabs = s.tabs.filter(t => !matches(t));
    if (tabs.length === s.tabs.length) return s;
    const index = s.tabs.findIndex(t => t.id === s.active);
    return { tabs, active: s.active === 'home' || tabs.some(t => t.id === s.active) ? s.active : tabs[Math.min(Math.max(index, 0), tabs.length - 1)]?.id ?? 'home' };
  });
  const closeDatabaseObjects = (connectionId: string, database: string) => closeMatching(t => t.connectionId === connectionId && t.database === database && t.kind === 'object' && !hasTableDraft(t.id));
  // Keep query editors alive during authentication, disconnects and reconnects.
  // Offline tabs are retained as placeholders; reconnect explicitly through Explorer.
  const closeOfflineTabs = (_ids: string[]) => { /* preserve workspace identity across disconnects */ };
  const removeConnectionTabs = (connectionId: string) => { state.tabs.filter(t => t.connectionId === connectionId).forEach(t => discardTableDraft(t.id)); closeMatching(t => t.connectionId === connectionId); };
  const nextTab = () => setState(s => {
    const ids = ['home', ...s.tabs.map(t => t.id)];
    return { ...s, active: ids[(ids.indexOf(s.active) + 1) % ids.length] };
  });
  const previousTab = () => setState(s => {
    const ids = ['home', ...s.tabs.map(t => t.id)];
    return { ...s, active: ids[(ids.indexOf(s.active) - 1 + ids.length) % ids.length] };
  });
  const reorderTab = (source: string, target: string, after: boolean) => setState(s => reorderWorkspace(s, source, target, after));
  return { ...state, persistenceError, closeOfflineTabs, closeDatabaseObjects, removeConnectionTabs, openObject, reorderTab, updateConnection, updateDatabase, activate, newQuery, updateSql, closeTab, closeMany, nextTab, previousTab };
}
