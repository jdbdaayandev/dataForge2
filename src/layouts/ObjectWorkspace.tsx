import ManagedObjectWorkspace from '../features/objects/ManagedObjectWorkspace';
import ProcedureWorkspace from '../features/objects/ProcedureWorkspace';
import TableWorkspaceTabs from '../features/table-data/TableWorkspaceTabs';
import { hasTableDraft } from '../features/table-data/table-drafts';
import type { ObjectTab } from '../features/workspace/useWorkspace';
import type { Connection } from '../features/explorer/connectionStore';
import type { Session } from '../features/explorer/useConnectionSessions';
import { Button } from '../components/ui';
import { Unplug, RefreshCw, Loader2 } from 'lucide-react';
import './object-reconnect.css';

interface Props {
  tab: ObjectTab;
  connection?: Connection;
  connected: boolean;
  sessionState?: Session['state'];
  onConnect: (connection: Connection) => void;
}

export default function ObjectWorkspace({ tab, connection, connected, sessionState, onConnect }: Props) {
  const pending = sessionState === 'connecting' || sessionState === 'disconnecting';
  const preserveDraft = tab.objectKind === 'Tables' && hasTableDraft(tab.id);
  const reconnect = <Button variant="primary" size="compact" disabled={!connection || pending} onClick={() => { if (connection && !pending) onConnect(connection); }}>
    {pending ? <Loader2 size={14} className="hx-reconnect-spin" aria-hidden="true"/> : <RefreshCw size={14} aria-hidden="true"/>}
    {sessionState === 'connecting' ? 'Connecting…' : sessionState === 'disconnecting' ? 'Disconnecting…' : 'Reconnect'}
  </Button>;
  const description = !connection ? 'This saved connection is no longer available.' : 'Reconnect to access this database object. Your workspace has been preserved.';
  return <section className="df-query" aria-label={tab.name}>
    {!connected && !preserveDraft ? <div className="hx-reconnect-empty">
      <div className="hx-reconnect-icon"><Unplug size={28} aria-hidden="true"/></div>
      <h2>{pending ? 'Connection in progress' : 'Connection disconnected'}</h2>
      <div className="hx-reconnect-target">{tab.database} / {tab.name}</div>
      <p role="status">{description}</p>
      {reconnect}
    </div> : <>
      {!connected && <div className="hx-reconnect-banner"><span role="status">Connection disconnected. Unsaved table edits are preserved.</span>{reconnect}</div>}
      {tab.objectKind === 'Tables' ? <TableWorkspaceTabs key={tab.id} tab={tab} connected={connected}/> :
        tab.objectKind === 'Procedures' ? <ProcedureWorkspace key={tab.id} tab={tab} connected={connected}/> :
        <ManagedObjectWorkspace key={tab.id} tab={tab} connected={connected} kind={tab.objectKind === 'Functions' ? 'function' : tab.objectKind === 'Triggers' ? 'trigger' : tab.objectKind === 'Events' ? 'event' : 'view'}/>}
    </>}
  </section>;
}
