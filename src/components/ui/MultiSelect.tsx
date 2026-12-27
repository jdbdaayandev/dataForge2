import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search } from 'lucide-react';
import { Checkbox } from './Checkbox';
import './searchable-select.css';
import './multi-select.css';

export interface MultiSelectOption { value: string; label: string; disabled?: boolean }
export interface MultiSelectProps {
    label: string;
    value: readonly string[];
    options: readonly MultiSelectOption[];
    onChange: (value: string[]) => void;
    disabled?: boolean;
    size?: 'default' | 'compact';
    placeholder?: string;
    allLabel?: string;
    id?: string;
}
export function MultiSelect({label,value,options,onChange,disabled=false,size='default',placeholder='Select options',allLabel,id}: MultiSelectProps) {
    const uid=useId();
    const trigger=useRef<HTMLButtonElement>(null), popup=useRef<HTMLDivElement>(null), search=useRef<HTMLInputElement>(null);
    const [open,setOpen]=useState(false), [query,setQuery]=useState('');
    const [host,setHost]=useState<HTMLElement|null>(null);
    const [position,setPosition]=useState({left:0,top:0,width:0,maxHeight:0});
    const chosen=new Set(value);
    const selected=options.filter(o=>chosen.has(o.value));
    const filtered=options.filter(o=>`${o.label} ${o.value}`.toLowerCase().includes(query.trim().toLowerCase()));
    const summary=selected.length===0?placeholder:allLabel&&selected.length===options.length?allLabel:selected.length===1?selected[0].label:`${selected.length} selected`;
    function show(){
        const el=trigger.current;if(!el||disabled)return;
        const r=el.getBoundingClientRect(), width=Math.min(Math.max(r.width,240),window.innerWidth-12);
        const below=window.innerHeight-r.bottom-8,above=r.top-8,height=Math.max(0,Math.min(300,Math.max(below,above)));
        setPosition({left:Math.max(6,Math.min(r.left,window.innerWidth-width-6)),top:below>=height?r.bottom+3:Math.max(6,r.top-height-3),width,maxHeight:height});
        setHost(el.closest('dialog[open]')??document.body);setQuery('');setOpen(true);
    }
    function close(restore=false){setOpen(false);if(restore)trigger.current?.focus();}
    useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
    useEffect(()=>{if(!open)return;search.current?.focus();
        const outside=(e:PointerEvent)=>{if(!trigger.current?.contains(e.target as Node)&&!popup.current?.contains(e.target as Node))setOpen(false);};
        const resize=()=>setOpen(false);
        const scroll=(e:Event)=>{if(!popup.current?.contains(e.target as Node))setOpen(false);};
        document.addEventListener('pointerdown',outside);window.addEventListener('resize',resize);window.addEventListener('scroll',scroll,true);
        return()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',resize);window.removeEventListener('scroll',scroll,true);};
    },[open]);
    return <><button id={id} ref={trigger} type="button" className="df-search-select df-multi-select" data-size={size} disabled={disabled} aria-label={`${label}: ${summary}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?uid:undefined} onClick={()=>open?close():show()} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();show();}}}><span title={summary}>{summary}</span><ChevronDown size={14} aria-hidden="true"/></button>
    {open&&!disabled&&host&&createPortal(<div id={uid} ref={popup} role="dialog" aria-label={label} className="df-search-popup df-multi-popup" data-size={size} style={position} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)&&e.relatedTarget!==trigger.current)close();}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}else if(e.key==='ArrowDown'&&e.target===search.current){e.preventDefault();popup.current?.querySelector<HTMLInputElement>('input[type=checkbox]:not(:disabled)')?.focus();}}}>
        <div className="df-search-field"><Search size={14} aria-hidden="true"/><input ref={search} aria-label={`Search ${label}`} placeholder="Search…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
        <div className="df-multi-options" role="group" aria-label={label}>{filtered.length?filtered.map(o=><div className="df-multi-option" key={o.value}><Checkbox size={size} checked={chosen.has(o.value)} disabled={o.disabled} label={o.label} onChange={e=>onChange(e.target.checked?[...new Set([...value,o.value])]:value.filter(v=>v!==o.value))}/></div>):<div className="df-search-empty">No matching options</div>}</div>
        <div className="df-multi-footer"><span aria-live="polite">{selected.length} of {options.length} selected</span><button type="button" onClick={()=>close(true)}>Done</button></div>
    </div>,host)}</>;
}
