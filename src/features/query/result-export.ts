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

/** Stream the selected rows without building a second full result array. */
export async function streamResult(format: 'csv'|'json', name: string, result: QueryResult, rows: QueryCell[][], indices: number[], headers: boolean, delimiter: string, safe: boolean, progress: (n:number)=>void, signal: AbortSignal) {
    const call = (action:string,id:string,chunk?:string) => invoke<string>('workspace_stream_result',{action,id,format,name,chunk});
    const check = () => { if(signal.aborted) throw new Error('Export cancelled'); };
    check();
    const id = await call('begin','');
    const columns = indices.map(i=>result.columns[i].name);
    let buffer = '';
    async function flush() { check(); if(buffer) { await call('append',id,buffer); buffer=''; } }
    async function push(text:string) {
        // Bound UTF-8 payload even for unusually large cells; preserve surrogate pairs.
        for(let offset=0;offset<text.length;) {
            let end=Math.min(offset+262144,text.length);
            if(end<text.length && /[\uD800-\uDBFF]/.test(text[end-1])) end--;
            buffer+=text.slice(offset,end); offset=end;
            if(buffer.length>=262144) await flush();
        }
    }
    const csvLine=(values:(string|null)[])=>makeCsv({columns:[],rows:[values]},false,delimiter,safe).slice(1);
    try {
        await push(format==='csv'?'\uFEFF'+(headers?csvLine(columns):''):'{"columns":'+JSON.stringify(columns)+',"rows":[');
        for(let i=0;i<rows.length;i++) {
            check();
            const values=indices.map(j=>exportValue(rows[i][j]));
            await push(format==='csv'?((i||headers?'\r\n':'')+csvLine(values)):((i?',':'')+JSON.stringify(values)));
            if((i+1)%1024===0) { await flush(); progress(i+1); await new Promise<void>(r=>setTimeout(r,0)); }
        }
        if(format==='json') await push(']}');
        await flush(); check();
        const path=await call('finish',id); progress(rows.length); return path;
    } catch(e) { await call('abort',id).catch(()=>{}); throw e; }
}

/** Write bounded batches of inline-string cells to the native Excel ZIP writer. */
export async function streamExcel(name: string, result: QueryResult, rows: QueryCell[][], indices: number[], headers: boolean, progress: (n:number)=>void, signal: AbortSignal) {
    const call = (action:string,id:string,chunk?:string) => invoke<string>('workspace_stream_result',{action,id,format:'xlsx',name,chunk});
    const check = () => { if(signal.aborted) throw new Error('Export cancelled'); };
    check();
    const id = await call('begin','',JSON.stringify([indices.length,headers?indices.map(i=>result.columns[i].name):[]]));
    let batch:string[]=[]; let size=0; let written=0;
    async function flush() {
        check(); if(!batch.length)return;
        await call('append',id,'['+batch.join(',')+']');
        written+=batch.length; batch=[]; size=0; progress(written);
        await new Promise<void>(r=>setTimeout(r,0));
    }
    try {
        for(const row of rows) {
            check();
            const values=indices.map(i=>exportValue(row[i]));
            if(values.some(v=>v!==null && v.length>32767)) throw Error('Cell exceeds Excel’s 32767-character limit');
            const encoded=JSON.stringify(values);
            if(encoded.length>2_000_000) throw Error('Excel row exceeds streaming chunk limit; export fewer columns or use CSV');
            if(batch.length>=512 || size+encoded.length>262144) await flush();
            batch.push(encoded); size+=encoded.length+1;
        }
        await flush(); check(); const path=await call('finish',id); progress(rows.length); return path;
    } catch(e) { await call('abort',id).catch(()=>{}); throw e; }
}
