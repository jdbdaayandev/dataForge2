import { subscribeMetadataChange } from '../explorer/metadata-events';
import { showNotice } from '../../components/ui/action-dialog';

import { useEffect, useRef, useState } from 'react';
import { Copy, RefreshCw, PencilRuler } from 'lucide-react';

import { Button } from '../../components/ui';

import AlterTableDialog from './AlterTableDialog';
import DdlEditor from './DdlEditor';
import TableDataWorkspace from './TableDataWorkspace';
import TableInformation from './TableInformation';

import { databaseHasPendingWork } from './table-drafts';
import { quoteTableIdentifier as q } from './table-data.service';
import { metadataValue } from './alter-table';

import type { ObjectTab } from '../workspace/useWorkspace';
import {
    executeQuery,
    type QueryResult,
} from '../query/query.service';

import './table-data.css';

const tabs = [
    'Data',
    'Structure',
    'Indexes',
    'Foreign Keys',
    'Triggers',
    'DDL',
    'Info',
] as const;

type Pane = typeof tabs[number];

// Serialize automatic counts across mounted table workspaces.
let countQueue: Promise<void> = Promise.resolve();

interface TableWorkspaceTabsProps {
    tab: ObjectTab;
    connected: boolean;
}

const designPanes: Pane[] = [
    'Structure',
    'Indexes',
    'Foreign Keys',
    'Info',
];

export default function TableWorkspaceTabs({
    tab,
    connected,
}: TableWorkspaceTabsProps) {
    const [pane, setPane] = useState<Pane>('Data');
    const [design, setDesign] = useState(false);

    const [dataRevision, setDataRevision] = useState(0);
    const [infoRevision, setInfoRevision] = useState(0);
    const [countSnapshot, setCountSnapshot] = useState<{scope: string; value: string; at: number} | null>(null);
    const countEpoch = useRef(0);
    const [countBusy, setCountBusy] = useState(false);
    const [countError, setCountError] = useState('');
    const [autoCount, setAutoCount] = useState(true);
    const countRequest = useRef<number | null>(null);
    const exact = connected && countSnapshot?.scope === scopeKey() ? countSnapshot : null;
    function scopeKey() { return JSON.stringify([connected, tab.connectionId, tab.database, tab.name]); }
    function invalidateCount() { countEpoch.current++; countRequest.current = null; setCountSnapshot(null); setCountBusy(false); setCountError(''); }
    function publishCount(value: string, at: number, epoch: number) {
        if (epoch !== countEpoch.current) return;
        setCountSnapshot(old => old?.scope === scopeKey() && old.at > at ? old : {scope: scopeKey(), value, at});
    }
    const [revision, setRevision] = useState(0);

    const scope = JSON.stringify([connected, tab.connectionId, tab.database, tab.name]);
    const requestKey = JSON.stringify([scope, pane]);
    const cache = useRef(new Map<string, QueryResult>());
    const fetchedAt = useRef(new Map<string, number>());
    const requests = useRef(new Map<string, Promise<QueryResult | null>>());
    const [, renderCache] = useState(0);
    const result = connected ? cache.current.get(requestKey) ?? null : null;
    const [failures, setFailures] = useState<Record<string, string>>({});
    const error = failures[requestKey] ?? '';
    const [notice, setNotice] = useState('');
    const [dataReady, setDataReady] = useState(false);
    const [pendingKey, setPendingKey] = useState<string | null>(null);
    const busy = pendingKey === requestKey;
    const failedKeys = useRef(new Set<string>());
    const dirtyKeys = useRef(new Set<string>());

    useEffect(() => {
        invalidateCount();
        fetchedAt.current.clear();
        cache.current.clear();
        requests.current.clear();
        failedKeys.current.clear();
        dirtyKeys.current.clear();
        setDataReady(false);
        setFailures({});
        setPendingKey(null);
        renderCache(v => v + 1);
        return () => { countEpoch.current++; countRequest.current = null; cache.current.clear(); requests.current.clear(); };
    }, [scope]);

    useEffect(() => subscribeMetadataChange(change => {
        if (!connected || change.connectionId !== tab.connectionId || change.sourceTabId === tab.id) return;
        invalidateCount();
        setInfoRevision(v => v + 1);
        const panes: Pane[] = change.scope === 'data' ? ['Info'] : ['Info','Structure','DDL','Indexes','Foreign Keys','Triggers'];
        for (const item of panes) {
            const key = JSON.stringify([scope, item]);
            dirtyKeys.current.add(key);
            failedKeys.current.delete(key);
        }
        setFailures({});
        setRevision(v => v + 1);
    }), [scope, tab.id]);

    function requestCount() {
        if (!connected || countRequest.current !== null) return;
        const epoch = countEpoch.current;
        countRequest.current = epoch;
        setCountBusy(true); setCountError('');
        countQueue = countQueue.catch(() => {}).then(async () => {
            if (countEpoch.current !== epoch) return;
            try {
                const r = await executeQuery({connectionId:tab.connectionId,database:tab.database,sql:`SELECT COUNT(*) AS exact_count FROM ${q(tab.database)}.${q(tab.name)}`,timeoutSeconds:60});
                const v = r.rows[0] && metadataValue(r,r.rows[0],'exact_count');
                if (!v || !/^\d+$/.test(v)) throw new Error('Exact count unavailable.');
                publishCount(v, Date.now(), epoch);
            } catch(e) { if (countEpoch.current === epoch) setCountError(String(e)); }
            finally { if (countEpoch.current === epoch) { countRequest.current = null; setCountBusy(false); } }
        });
    }
    useEffect(() => {
        if (connected && dataReady && autoCount && !exact && !countBusy && !countError) requestCount();
    }, [scope, dataReady, autoCount, exact, countBusy, countError, infoRevision]);

    useEffect(() => {
        if (!connected || requests.current.size) return;
        const order: Pane[] = ['Info', 'Structure', 'DDL', 'Indexes', 'Foreign Keys', 'Triggers'];
        if (pane !== 'Data') order.unshift(pane);
        else if (!dataReady) return;
        const target = order.find(item => {
            const key = JSON.stringify([scope, item]);
            return (!cache.current.has(key) || dirtyKeys.current.has(key)) && !failedKeys.current.has(key);
        });
        if (!target) return;
        const key = JSON.stringify([scope, target]);
        setPendingKey(key);
        dirtyKeys.current.delete(key);

        async function load() {
            const table =
                `${q(tab.database)}.${q(tab.name)}`;

            const literal = (value: string) => {
                const hex = Array.from(
                    new TextEncoder().encode(value),
                    (byte) => byte
                        .toString(16)
                        .padStart(2, '0'),
                ).join('');

                return `CONVERT(0x${hex} USING utf8mb4)`;
            };

            const where = `
                TABLE_SCHEMA = ${literal(tab.database)}
                AND TABLE_NAME = ${literal(tab.name)}
            `;

            let sql = '';

            switch (target) {
                case 'Structure':
                    sql = `SHOW FULL COLUMNS FROM ${table}`;
                    break;

                case 'Indexes':
                    sql = `SHOW INDEX FROM ${table}`;
                    break;

                case 'Foreign Keys':
                    sql = `
                        SELECT
                            CONSTRAINT_NAME,
                            COLUMN_NAME,
                            REFERENCED_TABLE_SCHEMA,
                            REFERENCED_TABLE_NAME,
                            REFERENCED_COLUMN_NAME
                        FROM information_schema.KEY_COLUMN_USAGE
                        WHERE ${where}
                        AND REFERENCED_TABLE_NAME IS NOT NULL
                        ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION
                    `;
                    break;

                case 'Triggers':
                    sql = `
                        SELECT
                            TRIGGER_NAME,
                            ACTION_TIMING,
                            EVENT_MANIPULATION,
                            ACTION_STATEMENT
                        FROM information_schema.TRIGGERS
                        WHERE EVENT_OBJECT_SCHEMA =
                            ${literal(tab.database)}
                        AND EVENT_OBJECT_TABLE =
                            ${literal(tab.name)}
                    `;
                    break;

                case 'DDL':
                    sql = `SHOW CREATE TABLE ${table}`;
                    break;

                case 'Info':
                    sql = `
                        SELECT
                            ENGINE,
                            TABLE_COLLATION,
                            TABLE_ROWS,
                            DATA_LENGTH,
                            INDEX_LENGTH,
                            AUTO_INCREMENT,
                            CREATE_TIME, UPDATE_TIME, ROW_FORMAT, AVG_ROW_LENGTH, DATA_FREE, TABLE_COMMENT,
                            (SELECT COUNT(*) FROM information_schema.COLUMNS c WHERE c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME) AS COLUMN_COUNT,
                            (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS i WHERE i.TABLE_SCHEMA = t.TABLE_SCHEMA AND i.TABLE_NAME = t.TABLE_NAME) AS INDEX_COUNT
                        FROM information_schema.TABLES t
                        WHERE ${where}
                    `;
                    break;

                default:
                    return null;
            }

            return executeQuery({
                connectionId: tab.connectionId,
                database: tab.database,
                sql,
                timeoutSeconds: 60,
            });
        }

        const started = load();
        requests.current.set(key, started);
        void started.then(response => {
            if (requests.current.get(key) !== started) return;
            if (response && !dirtyKeys.current.has(key)) { cache.current.set(key, response); fetchedAt.current.set(key, Date.now()); }
            setFailures(old => ({ ...old, [key]: '' }));
        }, error => {
            if (requests.current.get(key) !== started) return;
            if (dirtyKeys.current.has(key)) return;
            failedKeys.current.add(key);
            setFailures(old => ({ ...old, [key]: String(error) }));
        }).finally(() => {
            if (requests.current.get(key) !== started) return;
            requests.current.delete(key);
            setPendingKey(null);
            renderCache(v => v + 1);
            setRevision(v => v + 1);
        });
    }, [scope, pane, connected, dataReady, revision]);

    useEffect(() => {
        setNotice('');
    }, [pane, connected]);

    useEffect(() => {
        if (!connected) {
            setDesign(false);
        }
    }, [connected]);

    useEffect(() => {
        if (connected && dataReady) void import('./DdlEditorImpl').catch(() => {});
    }, [connected, dataReady]);

    // Support both text and hexadecimal DDL metadata.
    let ddl = '';

    if (pane === 'DDL' && result?.rows[0]) {
        try {
            ddl = metadataValue(
                result,
                result.rows[0],
                'Create Table',
            ) || '';
        } catch {
            ddl = '';
        }
    }

    const refresh = () => {
        if (pane === 'Info') { invalidateCount(); setInfoRevision(v => v + 1); }
        dirtyKeys.current.add(requestKey);
        failedKeys.current.delete(requestKey);
        setFailures(old => ({ ...old, [requestKey]: '' }));
        setRevision((value) => value + 1);
    };

    const openDesigner = async () => {
        if (!connected || busy || !result) {
            return;
        }

        if (
            databaseHasPendingWork(
                tab.connectionId,
                tab.database,
            )
        ) {
            await showNotice(
                'Save or discard pending data edits first.',
            );
            return;
        }

        setDesign(true);
    };

    const handleDesignComplete = () => {
        setDesign(false);
        invalidateCount();
        setInfoRevision(v => v + 1);
        cache.current.clear();
        failedKeys.current.clear();
        for (const key of requests.current.keys()) dirtyKeys.current.add(key);
        setFailures({});
        setRevision((value) => value + 1);
        setDataRevision((value) => value + 1);
    };

    async function copyDdl() {
        if (!ddl) {
            return;
        }

        try {
            await navigator.clipboard.writeText(ddl);
            setNotice('Copied SQL');
        } catch {
            setNotice('Unable to copy SQL');
        }
    }

    const display = (
        cell: QueryResult['rows'][number][number],
    ) => {
        if (cell.kind === 'null') {
            return 'NULL';
        }

        if (cell.kind === 'hex') {
            try {
                const hex = cell.value;

                if (
                    hex.length % 2 !== 0 ||
                    !/^[0-9a-f]*$/i.test(hex)
                ) {
                    return cell.value;
                }

                const bytes = new Uint8Array(hex.length / 2);

                for (let i = 0; i < hex.length; i += 2) {
                    bytes[i / 2] = parseInt(
                        hex.slice(i, i + 2),
                        16,
                    );
                }

                return new TextDecoder(
                    'utf-8',
                    { fatal: true },
                ).decode(bytes);
            } catch {
                return cell.value;
            }
        }

        return cell.value;
    };

    const getModeLabel = () => {
        switch (pane) {
            case 'Info':
                return 'Row count may be estimated';

            case 'Triggers':
                return 'Read-only';

            case 'DDL':
                return 'Generated table definition';

            default:
                return '';
        }
    };

    const modeLabel = getModeLabel();

    return (
        <div className="df-table-tabs-workspace">
            <div
                className="df-table-tabs"
                role="tablist"
                aria-label="Table workspace"
            >
                {tabs.map((item) => (
                    <button
                        key={item}
                        role="tab"
                        aria-selected={pane === item}
                        disabled={design}
                        onClick={() => setPane(item)}
                    >
                        {item}
                    </button>
                ))}
            </div>

            <div
                className="df-table-tab-content"
                hidden={pane !== 'Data'}
            >
                <TableDataWorkspace
                    key={dataRevision}
                    tab={tab}
                    connected={connected}
                    onInitialDataReady={() => setDataReady(true)}
                    onRequestCount={() => { invalidateCount(); setInfoRevision(v => v + 1); }}
                    exactCount={exact?.value ?? null}
                    onDataChanged={() => {
                        invalidateCount();
                        const key = JSON.stringify([scope, 'Info']);
                        setInfoRevision(v => v + 1);
                        dirtyKeys.current.add(key);
                        failedKeys.current.delete(key);
                        setRevision(v => v + 1);
                    }}
                />
            </div>

            {design && connected && (
                <AlterTableDialog
                    tab={tab}
                    onClose={() => setDesign(false)}
                    onDone={handleDesignComplete}
                />
            )}

            {pane !== 'Data' && (
                <div className="df-table-tab-content">
                    <div className="df-table-data-toolbar">
                        {designPanes.includes(pane) && (
                            <Button
                                size="compact"
                                variant="ghost"
                                disabled={
                                    !connected ||
                                    busy ||
                                    !result ||
                                    design
                                }
                                onClick={openDesigner}
                            >
                                <PencilRuler size={12} />
                                Design Table
                            </Button>
                        )}

                        <Button
                            size="compact"
                            variant="ghost"
                            disabled={
                                !connected ||
                                busy ||
                                design
                            }
                            onClick={refresh}
                        >
                            <RefreshCw size={12} />
                            Refresh
                        </Button>

                        {pane === 'DDL' && (
                            <>
                                <Button
                                    size="compact"
                                    variant="ghost"
                                    disabled={
                                        !ddl ||
                                        busy ||
                                        !connected
                                    }
                                    onClick={() => void copyDdl()}
                                >
                                    <Copy size={12} />
                                    Copy SQL
                                </Button>

                                <span role="status">
                                    {notice}
                                </span>
                            </>
                        )}

                        {modeLabel && (
                            <span className="df-table-data-mode">
                                {modeLabel}
                            </span>
                        )}
                    </div>

                    <div
                        className={
                            pane === 'DDL' &&
                            ddl &&

                            connected
                                ? 'df-ddl-pane'
                                : 'df-table-tab-scroll'
                        }
                    >
                        {!connected ? (
                            <p>Connection unavailable.</p>
                        ) : (!result && !error) ? (
                            <p>Loading…</p>
                        ) : error && !result ? (
                            <p role="alert">{error}</p>
                        ) : result ? (
                            <>
                                {busy && <span role="status">Refreshing…</span>}
                                {error && <p role="alert">Refresh failed: {error}</p>}
                                {result.truncated && (
                                    <p>Results truncated.</p>
                                )}

                                {pane === 'Info' ? (
                                    <TableInformation key={JSON.stringify([tab.connectionId, tab.database, tab.name, infoRevision])} tab={tab} result={result} exact={exact} countBusy={countBusy} countError={countError} onCount={requestCount} autoCount={autoCount} onAutoCount={setAutoCount} refreshedAt={fetchedAt.current.get(requestKey)} refreshing={busy} />
                                ) : pane === 'DDL' ? (
                                    ddl ? (
                                        <DdlEditor
                                            tabId={tab.id}
                                            value={ddl}
                                        />
                                    ) : (
                                        <p>
                                            No definition returned.
                                        </p>
                                    )
                                ) : result.rows.length ? (
                                    <table>
                                        <thead>
                                            <tr>
                                                {result.columns.map(
                                                    (column, index) => (
                                                        <th key={index}>
                                                            {column.name}
                                                        </th>
                                                    ),
                                                )}
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {result.rows.map(
                                                (row, rowIndex) => (
                                                    <tr key={rowIndex}>
                                                        {row.map(
                                                            (cell, index) => (
                                                                <td key={index}>
                                                                    {display(cell)}
                                                                </td>
                                                            ),
                                                        )}
                                                    </tr>
                                                ),
                                            )}
                                        </tbody>
                                    </table>
                                ) : (
                                    <p>No records returned.</p>
                                )}
                            </>
                        ) : null}
                    </div>
                </div>
            )}
        </div>
    );
}
