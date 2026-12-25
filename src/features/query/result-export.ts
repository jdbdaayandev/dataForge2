import {invoke} from '@tauri-apps/api/core';
import type { QueryCell, QueryResult } from './query.service';
export type ExportFormat = 'csv' | 'xlsx' | 'json';
export function exportValue(cell?: QueryCell): string | null {
    return !cell || cell.kind === 'null' ? null : cell.kind === 'hex' ? `0x${cell.value}` : cell.value;
}
export function buildExport(result: QueryResult, rows: QueryCell[][], indices: number[]) {
    return { columns: indices.map(i=>result.columns[i].name), rows: rows.map(row=>indices.map(i=>exportValue(row[i]))) };
}
export function makeCsv(data: ReturnType<typeof buildExport>, headers: boolean, delimiter: string, safe: boolean) {
    const quote=(value: string | null)=>{
        let v=value??'';
        if(safe && /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(v)) v="'"+v;
        return '"'+v.replace(/"/g,'""')+'"';
    };
    return '\uFEFF'+[...(headers?[data.columns]:[]),...data.rows].map(row=>row.map(quote).join(delimiter)).join('\r\n');
}
export async function saveResult(format: ExportFormat, name: string, data: ReturnType<typeof buildExport>, headers: boolean, delimiter: string, safe: boolean) {
    let blob: Blob;
    if(format==='xlsx') {
        const XLSX=await import('xlsx');
        const sheet=XLSX.utils.aoa_to_sheet([...(headers?[data.columns]:[]),...data.rows]);
        const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,sheet,'Results');
        blob=new Blob([XLSX.write(book,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    } else if(format==='json') {
        blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    } else blob=new Blob([makeCsv(data,headers,delimiter,safe)],{type:'text/csv;charset=utf-8'});
    if(blob.size>32*1024*1024)throw Error('Use Export Data for results above 32 MiB');
    return invoke<string>('workspace_save_result',{format,name,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))});
}
