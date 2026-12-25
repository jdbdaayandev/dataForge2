import { useState } from 'react';
import { Button } from '../../components/ui';
import DdlEditor from './DdlEditor';
import './schema-sql-preview.css';

interface Props {
    tabId: string;
    sql: string;
    validation: string;
    summary: string[];
    alter?: boolean;
    droppedFields?: string[];
}

export default function SchemaSqlPreview({tabId, sql, validation, summary, alter, droppedFields = []}: Props) {
    const [copyStatus, setCopyStatus] = useState<{sql:string; message:string} | null>(null);
    const statement = sql ? sql + ';' : '';
    async function copy() {
        try {
            await navigator.clipboard.writeText(statement);
            setCopyStatus({sql, message:'SQL copied'});
        } catch {
            setCopyStatus({sql, message:'Clipboard unavailable. Select SQL in the editor and press Ctrl+C.'});
        }
    }
    return <div className="df-create-table-preview df-schema-preview">
        <div className="df-schema-preview-toolbar">
            <strong>{alter ? 'ALTER TABLE' : 'CREATE TABLE'}</strong>
            <span role="status">{sql ? 'Ready for review' : validation ? 'Validation required' : 'No changes'}</span>
            <span className="df-schema-preview-spacer" />
            <span role="status">{copyStatus?.sql === sql ? copyStatus.message : ''}</span>
            <Button size="compact" disabled={!sql} onClick={() => void copy()}>Copy SQL</Button>
        </div>
        {summary.length > 0 && <div className="df-schema-preview-summary" aria-label="Change summary">
            {summary.map((item, i) => <span key={i}>{item}</span>)}
        </div>}
        {alter && sql && <div className="df-schema-preview-warning" role="note">
            Structural changes may rebuild or lock the table and cannot normally be rolled back. Back up important data first.
            {droppedFields.length > 0 && <strong> Data will be removed from columns: {droppedFields.join(', ')}.</strong>}
        </div>}
        {sql ? <DdlEditor tabId={tabId} value={statement}/> : <p role="status" className="df-create-table-validation">{validation || 'No changes'}</p>}
    </div>;
}
