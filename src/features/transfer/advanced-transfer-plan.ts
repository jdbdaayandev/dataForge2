/** Read-only configuration foundation. No database or filesystem operations. */
export type AdvancedFormat = 'csv' | 'xlsx' | 'json' | 'sql';
export interface AdvancedTransferPlan {
 readonly version: 1;
 readonly direction: 'import' | 'export';
 readonly format: AdvancedFormat;
 readonly connectionId: string;
 readonly database: string;
 readonly table: string;
 readonly columns: readonly string[];
 readonly batchSize: number;
 readonly errorPolicy: 'stop';
}
function validName(value: unknown): value is string {
 return typeof value === 'string' && value.trim().length > 0 && [...value].length <= 64 && !/[\x00-\x1f\x7f]/.test(value);
}
export function createAdvancedTransferPlan(input: AdvancedTransferPlan): AdvancedTransferPlan {
 if (!input || input.version !== 1 || !['import','export'].includes(input.direction) || !['csv','xlsx','json','sql'].includes(input.format)) throw new Error('Unsupported transfer configuration.');
 if (input.direction === 'import' && input.format === 'sql') throw new Error('SQL script import requires a separate reviewed workflow.');
 if (typeof input.connectionId !== 'string' || !input.connectionId.trim() || input.connectionId.length > 256 || /[\x00-\x1f\x7f]/.test(input.connectionId) || !validName(input.database) || !validName(input.table)) throw new Error('Invalid transfer endpoint.');
 if (!Array.isArray(input.columns) || !input.columns.length || input.columns.length > 4096 || !Array.from(input.columns).every(validName) || new Set(input.columns.map(c=>c.toLowerCase())).size !== input.columns.length) throw new Error('Invalid or duplicate columns.');
 if (!Number.isInteger(input.batchSize) || input.batchSize < 1 || input.batchSize > 1000 || input.errorPolicy !== 'stop') throw new Error('Invalid batch size or error policy.');
 // Explicit allowlist: never retain credentials, file paths or arbitrary extra fields.
 return Object.freeze({version:1,direction:input.direction,format:input.format,connectionId:input.connectionId,database:input.database,table:input.table,columns:Object.freeze([...input.columns]),batchSize:input.batchSize,errorPolicy:'stop'});
}
export function serializeAdvancedTransferPlan(input: AdvancedTransferPlan): string { return JSON.stringify(createAdvancedTransferPlan(input)); }
export function parseAdvancedTransferPlan(raw: string): AdvancedTransferPlan {
 if (typeof raw !== 'string' || raw.length > 1024*1024) throw new Error('Configuration exceeds size limit.');
 return createAdvancedTransferPlan(JSON.parse(raw));
}
