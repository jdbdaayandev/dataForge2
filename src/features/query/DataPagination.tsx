import { useId, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button, Checkbox, Input, Select } from '../../components/ui';
import './pagination-compact.css';

const options = [100,500,1000].map(n=>({value:String(n),label:String(n)}));
export interface DataPaginationProps {
    page:number; total:number|null; loaded:number; hasNext:boolean; server:boolean; busy:boolean; onCount:()=>void; limit:number; limited:boolean; truncated:boolean; elapsedMs:number;
    onPage:(page:number)=>void; onLimit:(limit:number)=>void; onLimited:(enabled:boolean)=>void;
}
export default function DataPagination({page,total,limit,limited,truncated,elapsedMs,onPage,onLimit,onLimited,loaded,hasNext,server,busy,onCount}:DataPaginationProps) {
    const id=useId();
    const [jump,setJump]=useState('');
    // Infer an exact count only from a complete terminal page. An empty
    // page beyond page one may be an arbitrary out-of-range jump.
    const resolvedTotal = total ?? (
        server && !truncated && !hasNext && (loaded > 0 || page === 1)
            ? (page - 1) * limit + loaded
            : null
    );
    const pages = resolvedTotal === null ? null : resolvedTotal === 0 ? 0 : limited ? Math.ceil(resolvedTotal / limit) : 1;
    const displayedPage = pages === 0 ? 0 : page;
    const valid=/^\d+$/.test(jump)&&Number.isSafeInteger(Number(jump))&&Number(jump)>=1&&(pages===null||Number(jump)<=pages)&&Number(jump)<=4294967295;
    const first=loaded?(limited?(page-1)*limit+1:1):0;
    const last=loaded?first+loaded-1:0;
    const fmt=(n:number)=>n.toLocaleString();
    return <div className="df-pagination-shell"><div className="df-grid-actions df-grid-tools df-grid-pagination df-pagination-inline" aria-label="Result pagination">
        <Button size="compact" variant="outline" type="button" title="First page" aria-label="First page" disabled={busy||page<=1} onClick={()=>onPage(1)}><ChevronsLeft/></Button>
        <Button size="compact" variant="outline" type="button" title="Previous page" aria-label="Previous page" disabled={busy||page<=1} onClick={()=>onPage(page-1)}><ChevronLeft/></Button>
        <span>{displayedPage} of {pages??"?"}</span>
        <Button size="compact" variant="outline" type="button" title="Next page" aria-label="Next page" disabled={busy||(pages===null?!hasNext:page>=pages)} onClick={()=>onPage(page+1)}><ChevronRight/></Button>
        <Button size="compact" variant="outline" type="button" title="Last page" aria-label="Last page" disabled={busy||pages===null||page>=pages} onClick={()=>{if(pages!==null)onPage(pages);}}><ChevronsRight/></Button>
        <form className="df-pagination-jump" onSubmit={e=>{e.preventDefault();if(valid&&!busy){onPage(Number(jump));setJump('');}}}>
            <label htmlFor={`${id}-jump`}>Go to page</label><Input size="compact" id={`${id}-jump`} inputMode="numeric" value={jump} placeholder="#" disabled={busy||pages===0||pages===1} onChange={e=>setJump(e.target.value)} aria-invalid={jump!==''&&!valid}/><Button size="compact" variant="outline" type="submit" disabled={busy||!valid||pages===0||pages===1}>Go</Button>
        </form>
        {server?<span title="Server pagination requires a bounded limit"><Checkbox size="compact" checked disabled label="Limit"/></span>:<Checkbox size="compact" checked={limited} disabled={busy} onChange={e=>onLimited(e.target.checked)} label="Limit"/>}
        <Select size="compact" label="Rows per page" value={String(limit)} options={options} disabled={busy||!limited} onChange={v=>onLimit(Number(v))}/>
        <span className="df-grid-count" title={truncated?'Backend truncated results; more database rows may exist.':server?'Database row range before local filtering':'Count of loaded, filtered records'}>{fmt(first)}–{fmt(last)} of {resolvedTotal===null?"?":fmt(resolvedTotal)} {server?"":"loaded"}{truncated?' · truncated':''}</span>
        {server&&<Button size="compact" variant="outline" type="button" disabled={busy} onClick={onCount}>Count</Button>}<span className="df-pagination-time">{(elapsedMs/1000).toFixed(3)}s</span>
    </div></div>;
}
