import { Database, FileCode, Home, LoaderCircle, AlertCircle } from 'lucide-react';
import { useCommands } from '../commands/CommandContext';
import { commands } from '../commands/registry';
import type { Connection } from '../features/explorer/connectionStore';
import type { Session } from '../features/explorer/useConnectionSessions';
import './status-bar.css';

type Props = {
  connection?: Connection;
  session?: Session;
  activeTab?: { title: string; sql?: string };
  tabCount: number;
  connectionCount: number;
};

export default function StatusBar({connection, session, activeTab, tabCount, connectionCount}: Props) {
  const state = connection ? session?.state ?? 'disconnected' : 'disconnected';
  const status = { connected: 'Connected', disconnected: 'Disconnected', connecting: 'Connecting…', disconnecting: 'Disconnecting…', unavailable: 'Unavailable' }[state];
  const { busy, error } = useCommands();
  const message = busy ? `${commands.find(c => c.id === busy)?.label ?? 'Command'}…` : error ? 'Command failed' : 'Ready';
  return <footer className="status-bar df-status" aria-label="Application status">
    <span className="df-status-item" title={connection ? `${connection.name} — ${connection.host}:${connection.port} (${status})${session?.version ? ` · ${session.version}` : ""}` : 'No active database connection'}>
      <Database size={12}/><span className="df-status-truncate">{connection?.name ?? 'No connection'}</span>
      <span className="df-status-connection" data-state={state}>{status}</span>
    </span>
    <span className="status-divider"/>
    <span className="df-status-item" role="status" title={error || message}>
      {busy ? <LoaderCircle size={12} className="df-status-spin"/> : error ? <AlertCircle size={12} className="df-status-error"/> : <span className="status-dot df-status-ready"/>}
      <span className="df-status-truncate">{message}</span>
    </span>
    <span className="status-divider"/>
    <span className="df-status-item" title={activeTab?.title ?? 'Home'}>{activeTab ? <FileCode size={12}/> : <Home size={12}/>}<span className="df-status-truncate">{activeTab?.title ?? 'Home'}{activeTab?.sql?.trim() ? ' · Draft' : ''}</span></span>
    <span className="status-spacer"/>
    <span className="df-status-count">{connectionCount} saved · {tabCount} workspace {tabCount === 1 ? 'tab' : 'tabs'}</span>
    <span className="status-divider"/>
    <span className="df-status-version">v2.0.0</span>
  </footer>;
}
