import { confirmAction, showNotice } from '../../components/ui/action-dialog';
import type { QueryResult, QueryCell } from '../query/query.service';
import type { TableMetadata } from './table-metadata';
import type { TableView } from './table-filter';
export interface TableDraft { view?: TableView; original: QueryResult; result: QueryResult; metadata: TableMetadata; changed: Set<string>; deleted?: Set<number>; inserted?: Record<string, QueryCell>[] }
export const savingTables = new Set<string>();
export const uncertainTables = new Set<string>();
const drafts = new Map<string, TableDraft>();
export const getTableDraft = (id: string) => drafts.get(id);
export const hasTableDraft = (id: string) => drafts.has(id);
export function putTableDraft(id: string, draft: TableDraft) { if (draft.changed.size || draft.deleted?.size || draft.inserted?.length) drafts.set(id,draft); else drafts.delete(id); }
export function discardTableDraft(id: string) { drafts.delete(id); }
export async function confirmTableDiscard(ids: string[]) { if(ids.some(id=>savingTables.has(id))) {await showNotice('Wait for the save to finish.');return false;} if(ids.some(id=>uncertainTables.has(id))) {return await confirmAction('Transaction outcome unknown. Verify database records before closing. Discard local changes?');} return !ids.some(hasTableDraft) || await confirmAction('Discard staged table edits? No changes have been saved to the database.'); }
export function sameCell(a: QueryCell, b: QueryCell) { return a.kind === b.kind && (a.kind === 'null' || (b.kind !== 'null' && a.value === b.value)); }
export function databaseHasPendingWork(connectionId: string, database: string) {
    const prefix = `object:${JSON.stringify([connectionId,database]).slice(0,-1)},`;
    return [...drafts.keys(), ...savingTables, ...uncertainTables].some(id=>id.startsWith(prefix));
}
