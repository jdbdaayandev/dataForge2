import ProcedureDesigner from './ProcedureDesigner';
import ObjectDependencies from './ObjectDependencies';
import ProcedureExecution from './ProcedureExecution';
import ProcedureActions from './ProcedureActions';
import { useEffect, useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { EmptyState } from '../../components/ui/Feedback';
import { Button } from '../../components/ui';
import DdlEditor from '../table-data/DdlEditor';
import type { ObjectTab } from '../workspace/useWorkspace';
import { mysqlObjectDriver, type ObjectDefinition } from './object.service';
import './procedure-workspace.css';

export default function ProcedureWorkspace({tab, connected}: {tab: ObjectTab; connected: boolean}) {
    const [designer,setDesigner] = useState(false);
    const [definition, setDefinition] = useState<ObjectDefinition | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [revision, setRevision] = useState(0);
    const [pane, setPane] = useState<'Definition' | 'Info' | 'Execute' | 'Dependencies'>('Definition');
    useEffect(() => {
        let active = true;
        setDesigner(false); setDefinition(null); setError(''); setNotice(''); setBusy(connected);
        if (connected) {
            void mysqlObjectDriver.readDefinition({connectionId:tab.connectionId, database:tab.database, name:tab.name, kind:'procedure'})
                .then(value => { if (active) setDefinition(value); })
                .catch(reason => { if (active) setError(String(reason)); })
                .finally(() => { if (active) setBusy(false); });
        }
        return () => { active = false; };
    }, [connected, tab.connectionId, tab.database, tab.name, revision]);
    async function copy() {
        if (!connected || !definition || busy) return;
        try { await navigator.clipboard.writeText(definition.ddl); setNotice('SQL copied'); }
        catch { setNotice('Unable to copy SQL'); }
    }
    return <div className="hx-procedure">
        <div className="df-table-tabs" role="tablist" aria-label="Procedure workspace">
            {(['Definition','Info','Execute','Dependencies'] as const).map(value => <button key={value} role="tab" aria-selected={pane === value} onClick={() => setPane(value)}>{value}</button>)}
        </div>
        <div className="hx-procedure-toolbar">
            <Button size="compact" disabled={!connected || busy} onClick={() => setRevision(v => v + 1)}><RefreshCw size={12}/>Refresh</Button>
            <Button size="compact" disabled={!connected || busy || !definition} onClick={() => void copy()}><Copy size={12}/>Copy SQL</Button>
            <Button size="compact" disabled={!connected || busy} onClick={()=>setDesigner(v=>!v)}>Procedure Designer</Button>
            <span role="status">{notice}</span><span className="hx-procedure-mode">Read-only</span>
        </div>
        {designer && connected && !busy && <ProcedureDesigner key={tab.id} database={tab.database} onClose={()=>setDesigner(false)}/>}
        {!designer && (pane === 'Definition' || pane === 'Info') && connected && !busy && definition && <ProcedureActions tab={tab} definition={definition} onDone={()=>{setNotice("Change applied; refresh Explorer to update the object list.");setRevision(v=>v+1);}}/>}
        <div className="hx-procedure-body">
            {!connected ? <EmptyState tone="disconnected" title="Connection unavailable"/> : busy ? <EmptyState loading title="Loading procedure definition…"/> : error ? <EmptyState tone="error" title="Unable to load procedure" description={error} onRetry={()=>setRevision(v=>v+1)}/> : definition ? pane === 'Definition' ? <DdlEditor tabId={`procedure:${tab.id}`} value={definition.ddl}/> : pane === 'Execute' ? <ProcedureExecution key={tab.id+':'+revision} tab={tab} definition={definition}/> : pane === 'Dependencies' ? <ObjectDependencies key={revision} tab={tab} kind="procedure"/> : <dl>
                {Object.entries({'Database':definition.database,'Procedure':definition.name,'SQL mode':definition.sqlMode,'Client character set':definition.characterSetClient,'Connection collation':definition.collationConnection}).map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value ?? 'Unavailable'}</dd></div>)}
            </dl> : <EmptyState title="No definition available" onRetry={()=>setRevision(v=>v+1)}/>}
        </div>
    </div>;
}
