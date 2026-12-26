import { backupStructure, loadBackupInventory } from '../backup/backup.service';
import { workspaceFolder } from '../workspace/workspace.service';
import type { GuardianAssessment } from './guardian.service';
import type { RecoveryPlan } from './recovery-plan';
const logKey = 'hexora.guardian.activity.v1';
export type Activity = { at: number; kind: string; risk: string; decision: string };
export function readActivity(): Activity[] {
    const raw: unknown = JSON.parse(localStorage.getItem(logKey) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is Activity => !!x && typeof x.at === 'number' && typeof x.kind === 'string' && typeof x.risk === 'string' && typeof x.decision === 'string').slice(0,200) : [];
}
export function recordActivity(a: GuardianAssessment, decision: string) {
    try { localStorage.setItem(logKey, JSON.stringify([{at:Date.now(),kind:a.statementKind,risk:a.risk,decision},...readActivity()].slice(0,200))); } catch { /* advisory activity only */ }
}
export function clearActivity() { localStorage.removeItem(logKey); }
export async function createRecovery(connectionId: string, plan: RecoveryPlan) {
    const { database } = plan;
    const inventory = await loadBackupInventory(connectionId,database);
    if (inventory.database !== database) throw new Error('Backup inventory does not match selected database.');
    const visible = inventory.objects.filter(o=>o.kind==='BASE TABLE').map(o=>o.name);
    const tables = plan.tables ?? visible;
    if (tables.some(t => !visible.includes(t))) throw new Error('A target table is not visible as a base table. Backup stopped.');
    if (!tables.length) throw new Error('No visible base tables available for recovery.');
    const folder = await workspaceFolder('Recovery');
    const jobId = crypto.randomUUID();
    const separator = folder.includes('\\') ? '\\' : '/';
    const destination = `${folder}${separator}recovery-${jobId}.sql.gz`;
    const result = await backupStructure({connectionId,database,tables,destination,jobId,includeStructure:true,includeData:true,includeObjects:plan.tables === null,compressed:true});
    if (result.destination !== destination || result.tables !== tables.length || !/^\d+$/.test(result.bytes) || result.bytes === '0') throw new Error('Backup completion could not be confirmed.');
    return result.destination;
}
