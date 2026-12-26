import { Button, Checkbox, Input } from '../../components/ui';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { List, Columns3, Download, ArrowUpDown, ScanLine, X, Eye, Trash2, Undo2 } from 'lucide-react';
import DataPagination from './DataPagination';
import './grid-loading.css';
import ResultExportDialog from './ResultExportDialog';
import type { QueryCell, QueryResult } from './query.service';

type Point = { row: number; col: number };
type Selection = { anchor: Point; end: Point };
function display(cell?: QueryCell) {
    return !cell || cell.kind === 'null' ? 'NULL' : cell.kind === 'hex' ? `0x${cell.value}` : cell.value;
}
function bounds(s: Selection) {
    return { top: Math.min(s.anchor.row,s.end.row), bottom: Math.max(s.anchor.row,s.end.row), left: Math.min(s.anchor.col,s.end.col), right: Math.max(s.anchor.col,s.end.col) };
}
function tsv(value: string) { return /[\t\r\n"]/.test(value) ? `"${value.replace(/"/g,'""')}"` : value; }
export default function QueryResultGrid({ result, onServerPage, busy, onEdit, isModified, onDeleteRows, onUndoDelete, isDeleted, paginationLocked, onDirectExport, directInput, loadingData = false, awaitingData = false }: { loadingData?: boolean; awaitingData?: boolean; result: QueryResult; onServerPage:(page:number,limit:number,count:boolean)=>void; busy:boolean; onEdit?: (row: QueryCell[], col: number, value: QueryCell) => string | void; isModified?: (row: QueryCell[], col: number) => boolean; onDeleteRows?: (rows: QueryCell[][]) => void; onUndoDelete?: (rows: QueryCell[][]) => void; isDeleted?: (row: QueryCell[]) => boolean; paginationLocked?: boolean; directInput?: import("./query.service").QueryInput; onDirectExport?: (format: import("./result-export").ExportFormat)=>void }) {
    const [editing,setEditing] = useState<{row:QueryCell[];col:number;value:string}|null>(null);
    const scroll = useRef<HTMLDivElement>(null);
    const [selection,setSelection] = useState<Selection | null>(null);
    const [inspector,setInspector] = useState(false);
    const [exportOpen,setExportOpen] = useState(false);
    const [notice,setNotice] = useState('');
    const [page,setPage] = useState(0);
    const [limit,setLimit] = useState(1000);
    const [search,setSearch] = useState('');
    const [hidden,setHidden] = useState<number[]>([]);
    const [sort,setSort] = useState<{col:number;desc:boolean}|null>(null);
    const visible = useMemo(()=>result.columns.map((_,i)=>i).filter(i=>!hidden.includes(i)),[result.columns,hidden]);
    const filtered = useMemo(()=>{
        const q=search.toLowerCase();
        // Reuse the result array when no transformation is needed.
        if (!q && !sort) return result.rows;
        const list = q ? result.rows.filter(row=>row.some(c=>display(c).toLowerCase().includes(q))) : result.rows.slice();
        if(sort) {
            const collator = new Intl.Collator(undefined, { numeric: true });
            list.sort((a,b)=>{const x=a[sort.col],y=b[sort.col]; const cmp=x?.kind==='null'?(y?.kind==='null'?0:-1):y?.kind==='null'?1:collator.compare(display(x),display(y));return sort.desc?-cmp:cmp;});
        }
        return list;
    },[result,search,sort]);
    const server=!!result.page;
    const pageSize=limit;
    const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
    const current=server?(result.page??1)-1:Math.min(page,pages-1);
    const pageRows=useMemo(()=>server?filtered:filtered.slice(current*(server?(result.limit??1000):pageSize),(current+1)*pageSize),[filtered,current,pageSize,server,result.limit]);
    useEffect(()=>{setPage(0);if(!server){setHidden([]);setSort(null);setSearch('');}},[result]);
    useEffect(()=>{setSelection(null);scroll.current?.scrollTo({top:0});},[pageRows,hidden]);
    useEffect(()=>{setSelection(null);setNotice('');},[result]);
    const columns = useMemo<ColumnDef<QueryCell[]>[]>(() => [
        { id:'number', header:'#', size:54, enableResizing:false },
        ...result.columns.map((column,index): ColumnDef<QueryCell[]> => ({ id:`c${index}`, header:column.name, accessorFn:row=>row[index], size:160,minSize:65,maxSize:900 })),
    ],[result.columns]);
    const table = useReactTable({data:pageRows,columns,state:{columnVisibility:Object.fromEntries(hidden.map(i=>[`c${i}`,false]))},getCoreRowModel:getCoreRowModel(),columnResizeMode:'onChange'});
    function autoFit() {
        const canvas=document.createElement('canvas');
        const ctx=canvas.getContext('2d');
        if(ctx)ctx.font='11px '+(scroll.current ? getComputedStyle(scroll.current).fontFamily : 'sans-serif');
        const measure=(v:string)=>ctx?.measureText(v.slice(0,512)).width ?? v.slice(0,512).length*7;
        const sizes:Record<string,number>={};
        for(const i of visible){
            let width=measure(result.columns[i].name)+measure(result.columns[i].dataType)+42;
            // Sample across the result rather than measuring every cell on the UI thread.
            const stride = Math.max(1, Math.ceil(filtered.length / 1000));
            for(let r=0;r<filtered.length;r+=stride)width=Math.max(width,measure(display(filtered[r][i]))+24);
            if(filtered.length)width=Math.max(width,measure(display(filtered[filtered.length-1][i]))+24);
            sizes[`c${i}`]=Math.min(900,Math.max(65,Math.ceil(width)));
        }
        table.setColumnSizing(old=>({...old,...sizes}));
    }
    const rows = table.getRowModel().rows;
    const lastRow = rows.length-1, lastCol = result.columns.length-1;
    const virtual = useVirtualizer({count:rows.length,getScrollElement:()=>scroll.current,estimateSize:()=>26,overscan:12,scrollMargin:28});
    const range = selection ? bounds(selection) : null;
    const valid = !!range && range.bottom<=lastRow && range.right<=lastCol;
    const selectedRows = valid && range ? pageRows.slice(range.top, range.bottom+1) : [];
    function select(anchor:Point,end=anchor) { if(lastRow<0||lastCol<0)return; setSelection({anchor,end}); setNotice(''); scroll.current?.focus({preventScroll:true}); }
    function all() { select({row:0,col:0},{row:lastRow,col:lastCol}); }
    async function copy(headers=false) {
        if(!range||!valid)return;
        const lines:string[]=[];
        if(headers)lines.push(visible.filter(i=>i>=range.left&&i<=range.right).map(i=>tsv(result.columns[i].name)).join('\t'));
        for(let r=range.top;r<=range.bottom;r++)lines.push(visible.filter(i=>i>=range.left&&i<=range.right).map(i=>tsv(display(pageRows[r][i]))).join('\t'));
        try {await navigator.clipboard.writeText(lines.join('\r\n'));setNotice('Copied to clipboard');} catch {setNotice('Clipboard unavailable');}
    }
    function key(e:KeyboardEvent<HTMLDivElement>) {
        const k=e.key.toLowerCase(), mod=e.ctrlKey||e.metaKey;
        if(mod&&(k==='a'||k==='c')) {e.preventDefault();e.stopPropagation();if(k==='a')all();else void copy(e.shiftKey);return;}
        if(k==='escape'){setSelection(null);return;}
        if(!['arrowup','arrowdown','arrowleft','arrowright','home','end','pageup','pagedown'].includes(k)||lastRow<0||lastCol<0)return;
        e.preventDefault();e.stopPropagation();
        const p=selection?.end??{row:0,col:visible[0]??0};
        const position=Math.max(0,visible.indexOf(p.col));
        const nextPosition=k==='home'?0:k==='end'?visible.length-1:Math.max(0,Math.min(visible.length-1,position+(k==='arrowleft'?-1:k==='arrowright'?1:0)));
        const step=Math.max(1,Math.floor((scroll.current?.clientHeight??260)/26)-1);
        const next={row:Math.max(0,Math.min(lastRow,p.row+(k==='arrowup'?-1:k==='arrowdown'?1:k==='pageup'?-step:k==='pagedown'?step:0))),col:visible[nextPosition]??0};
        select(e.shiftKey&&selection?selection.anchor:next,next);virtual.scrollToIndex(next.row,{align:'auto'});
        const el=scroll.current; if(el){const left=54+table.getVisibleLeafColumns().slice(1,nextPosition+1).reduce((n,c)=>n+c.getSize(),0);const right=left+(table.getColumn(`c${next.col}`)?.getSize()??160);if(left<el.scrollLeft+54)el.scrollLeft=Math.max(0,left-54);else if(right>el.scrollLeft+el.clientWidth)el.scrollLeft=right-el.clientWidth;}
    }
    const inspected=selection?.end;
    const inspectedCell=inspected && valid ? pageRows[inspected.row]?.[inspected.col] : undefined;
    return <>{exportOpen&&<ResultExportDialog directInput={directInput} result={result} pageRows={pageRows} filtered={filtered} visible={visible} onDirectExport={onDirectExport ? format=>{setExportOpen(false);onDirectExport(format);} : undefined} onClose={()=>setExportOpen(false)} onExport={()=>setNotice("Export prepared")}/>}<div className="df-grid-actions df-grid-tools">
        <Input size="compact" aria-label="Search loaded results" placeholder={server?"Search fetched page…":"Search results…"} value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/>
        <details className="df-grid-columns"><summary><Columns3 size={12}/> Columns ({visible.length})</summary><div>{result.columns.map((c,i)=><Checkbox key={i} size="compact" label={c.name} checked={!hidden.includes(i)} disabled={visible.length===1&&!hidden.includes(i)} onChange={()=>setHidden(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i])}/>)}</div></details>
        <Button size="compact" variant="outline" type="button" onClick={()=>setExportOpen(true)} disabled={busy||!result.columns.length}><Download/> Export</Button>
        {onDeleteRows && <Button size="compact" variant="outline" type="button" disabled={busy || !selectedRows.some(row=>!isDeleted?.(row))} onClick={()=>onDeleteRows(selectedRows.filter(row=>!isDeleted?.(row)))}><Trash2/> Delete rows</Button>}
        {onUndoDelete && <Button size="compact" variant="outline" type="button" disabled={busy || !selectedRows.some(row=>isDeleted?.(row))} onClick={()=>onUndoDelete(selectedRows)}><Undo2/> Undo delete</Button>}
        <Button size="compact" variant="outline" type="button" title="Estimate widths from up to 1,001 sampled rows" onClick={autoFit}><ScanLine/> Auto-fit</Button>
        <Button size="compact" variant="outline" type="button" aria-pressed={inspector} onClick={()=>setInspector(v=>!v)}><Eye/> Inspector</Button>
        <span className="df-grid-count">{notice||`${filtered.length} ${server?"page":"loaded"} rows${result.truncated?' · truncated':''}`}</span>
    </div>
    <div className="df-grid-inspector-layout"><div className="df-grid-loading-region" aria-busy={loadingData}><div className="df-result-scroll" ref={scroll} tabIndex={0} onKeyDown={key} role="grid" aria-label="Query results" aria-rowcount={rows.length+1} aria-colcount={visible.length+1} aria-multiselectable="true">
        <div style={{width:table.getTotalSize(),minWidth:'100%'}}>
            <div className="df-grid-header" role="rowgroup">{table.getHeaderGroups().map(group=><div role="row" className="df-grid-row" key={group.id}>{group.headers.map(header=>{
                const col=header.column.id==='number'?-1:Number(header.column.id.slice(1));
                return <div role="columnheader" className={`df-grid-cell df-grid-heading${col<0?' df-grid-index':''}`} key={header.id} style={{width:header.getSize()}} title={col<0?'Select all':result.columns[col]?.dataType} onClick={()=>{if(col<0)all();else {setSort(old=>old?.col===col?old.desc?null:{col,desc:true}:{col,desc:false});setPage(0);}}}>
                    {col<0?<List size={12}/>:<><span>{result.columns[col].name}</span><small>{result.columns[col].dataType}</small><span title="Sort loaded results">{sort?.col===col?(sort.desc?'↓':'↑'):<ArrowUpDown size={10}/>}</span></>}
                    {header.column.getCanResize()&&<div className="df-column-resize" onClick={e=>e.stopPropagation()} onMouseDown={header.getResizeHandler()} onTouchStart={header.getResizeHandler()} onDoubleClick={e=>{e.stopPropagation();header.column.resetSize();}}/>}
                </div>;
            })}</div>)}</div>
            <div role="rowgroup" style={{height:virtual.getTotalSize(),position:'relative'}}>{virtual.getVirtualItems().map(item=>{
                const row=rows[item.index];return <div role="row" aria-rowindex={item.index+2} key={row.id} className={`df-grid-row df-grid-data${item.index%2?' df-grid-stripe':''}${isDeleted?.(row.original)?' df-grid-deleted':''}`} style={{transform:`translateY(${item.start-28}px)`,height:item.size}}>{row.getVisibleCells().map(cell=>{
                    const col=cell.column.id==='number'?-1:Number(cell.column.id.slice(1));const value=col<0?String(current*(server?(result.limit??1000):pageSize)+item.index+1):display(row.original[col]);
                    const active=!!(valid&&range&&item.index>=range.top&&item.index<=range.bottom&&(col<0||col>=range.left&&col<=range.right));
                    return <div role={col<0?'rowheader':'gridcell'} aria-selected={active} key={cell.id} title={value.slice(0,512)} style={{width:cell.column.getSize()}} className={`df-grid-cell${col<0?' df-grid-index':''}${col>=0&&row.original[col]?.kind==='null'?' df-grid-null':''}${active?' df-grid-selected':''}${isModified?.(row.original,col)?' df-grid-modified':''}`} onDoubleClick={()=>{if(col>=0){select({row:item.index,col});if(onEdit&&!busy&&!isDeleted?.(row.original)&&row.original[col]?.kind!=='hex')setEditing({row:row.original,col,value:row.original[col]?.kind==='null'?'':display(row.original[col])});else setInspector(true);}}} onClick={e=>{if(col<0)select({row:e.shiftKey&&selection?selection.anchor.row:item.index,col:0},{row:item.index,col:lastCol});else {const p={row:item.index,col};select(e.shiftKey&&selection?selection.anchor:p,p);}}}>{editing?.row===row.original&&editing.col===col ? <Input size="compact" autoFocus aria-label="Edit cell (Enter to stage, Ctrl+Enter for NULL, Escape to cancel)" value={editing.value} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()} onChange={e=>setEditing({...editing,value:e.target.value})} onBlur={()=>setEditing(null)} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){setEditing(null);return;}if(e.key==='Enter'){e.preventDefault();const error=onEdit?.(editing.row,col,e.ctrlKey?{kind:'null'}:{kind:'text',value:editing.value});if(error)setNotice(error);else setEditing(null);}}}/> : value.slice(0,512)}</div>;
                })}</div>;
            })}</div>
        </div>{!rows.length&&!loadingData&&<div className="df-grid-empty">{awaitingData ? "No data loaded. Click Refresh to retry." : "No rows returned."}</div>}
    </div>{loadingData && <div className="df-grid-loading-overlay" role="status"><div className="df-grid-loading-track" aria-hidden="true"/><div className="df-grid-loading-card"><span className="df-grid-loading-spinner" aria-hidden="true"/><strong>{awaitingData ? 'Loading table data' : 'Refreshing table data'}</strong><small>{awaitingData ? 'Retrieving records from the database…' : 'Previous records remain visible until ready.'}</small></div></div>}</div>{inspector && <aside className="df-cell-inspector" aria-label="Cell inspector"><div className="df-inspector-heading"><strong>Cell inspector</strong><Button size="compact" variant="ghost" type="button" title="Close inspector" aria-label="Close inspector" onClick={()=>setInspector(false)}><X size={13}/></Button></div>{inspectedCell && inspected ? <><div className="df-inspector-meta">{result.columns[inspected.col].name} · {result.columns[inspected.col].dataType} · Row {current*(server?(result.limit??1000):pageSize)+inspected.row+1}</div><textarea aria-label="Full returned cell value" readOnly value={display(inspectedCell)}/><div className="df-inspector-meta">{inspectedCell.kind==='null'?'SQL NULL':`${display(inspectedCell).length.toLocaleString()} characters`}</div></> : <div className="df-inspector-meta">Select a cell to inspect its value.</div>}</aside>}</div><DataPagination page={current+1} total={server?(result.total??null):filtered.length} loaded={server?result.rows.length:pageRows.length} hasNext={!!result.hasNext} server={server} busy={busy||!!paginationLocked} limit={server?(result.limit??1000):limit} truncated={result.truncated} elapsedMs={result.elapsedMs} onCount={()=>onServerPage(current+1,result.limit??1000,true)} onPage={p=>server?onServerPage(p,result.limit??1000,result.total!=null):setPage(p-1)} onLimit={n=>{if(server)onServerPage(1,n,result.total!=null);else{setLimit(n);setPage(0);}}}/></>;
}
