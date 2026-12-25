import { invoke } from '@tauri-apps/api/core';

export type TransferFormat = 'csv' | 'xlsx' | 'json' | 'sql';
export type TransferDirection = 'import' | 'export';
export interface TransferPlan {
    connectionId: string;
    database: string;
    table: string;
    direction: TransferDirection;
    format: TransferFormat;
}
export interface TransferPreview {
    qualifiedTable: string;
    direction: TransferDirection;
    format: TransferFormat;
    executable: false;
}
export type TransferStatus = 'queued' | 'running' | 'cancelling' | 'cancelled' | 'completed' | 'failed';
export interface TransferProgress {
    jobId: string;
    status: TransferStatus;
    rowsProcessed: string;
    bytesProcessed: string;
    totalRows: string | null;
    message?: string;
}
export function validateTransfer(input: TransferPlan): Promise<TransferPreview> {
    return invoke<TransferPreview>('database_transfer_validate', { input });
}

export interface CsvExportInput { connectionId:string; database:string; table:string; columns:string[]; destination:string; headers:boolean; jobId:string; }
export interface CsvProgress { jobId:string; rowsProcessed:string; bytesProcessed:string; }
export function exportCsv(input:CsvExportInput):Promise<CsvProgress>{return invoke('database_csv_export',{input});}

export function exportXlsx(input:CsvExportInput):Promise<CsvProgress>{return invoke('database_xlsx_export',{input});}

export function exportText(input:CsvExportInput,format:'json'|'sql'):Promise<CsvProgress>{return invoke('database_text_export',{input:{...input,format}});}
