import { showNotice } from '../../components/ui/action-dialog';

import { useEffect, useState } from 'react';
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
    const [revision, setRevision] = useState(0);

    const requestKey = JSON.stringify([pane, connected, tab.connectionId, tab.database, tab.name, revision]);
    const [loaded, setLoaded] = useState<{ key: string; value: QueryResult } | null>(null);
    // A previous pane's result must never be rendered as the current pane's metadata.
    const result = loaded?.key === requestKey ? loaded.value : null;
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let active = true;

        setLoaded(null);
        setError('');
        setBusy(false);

        if (pane === 'Data' || !connected) {
            return;
        }

        setBusy(true);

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

            switch (pane) {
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

        void load()
            .then((response) => {
                if (active) {
                    if (response) setLoaded({ key: requestKey, value: response });
                }
            })
            .catch((error) => {
                if (active) {
                    setError(String(error));
                }
            })
            .finally(() => {
                if (active) {
                    setBusy(false);
                }
            });

        return () => {
            active = false;
        };
    }, [
        requestKey,
        pane,
        connected,
        tab.connectionId,
        tab.database,
        tab.name,
        revision,
    ]);

    useEffect(() => {
        setNotice('');
    }, [pane, revision, connected]);

    useEffect(() => {
        if (!connected) {
            setDesign(false);
        }
    }, [connected]);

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
                            !busy &&
                            !error &&
                            connected
                                ? 'df-ddl-pane'
                                : 'df-table-tab-scroll'
                        }
                    >
                        {!connected ? (
                            <p>Connection unavailable.</p>
                        ) : busy ? (
                            <p>Loading…</p>
                        ) : error ? (
                            <p role="alert">{error}</p>
                        ) : result ? (
                            <>
                                {result.truncated && (
                                    <p>Results truncated.</p>
                                )}

                                {pane === 'Info' ? (
                                    <TableInformation key={JSON.stringify([tab.connectionId, tab.database, tab.name, revision])} tab={tab} result={result} />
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
