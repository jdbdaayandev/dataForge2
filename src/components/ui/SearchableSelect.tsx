import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import './searchable-select.css';

export interface SearchableSelectOption { value: string; label: string; group?: string; keywords?: string }
export interface SearchableSelectProps {
    label: string; value: string; options: readonly SearchableSelectOption[];
    onChange: (value: string) => void; disabled?: boolean;
    size?: 'default' | 'compact'; placeholder?: string; id?: string;
}
export function SearchableSelect({label,value,options,onChange,disabled=false,size='default',placeholder='Select an option',id}: SearchableSelectProps) {
    const uid=useId(); const listId=`${uid}-list`;
    const trigger=useRef<HTMLButtonElement>(null);
    const popup=useRef<HTMLDivElement>(null);
    const search=useRef<HTMLInputElement>(null);
    const [open,setOpen]=useState(false);
    const [query,setQuery]=useState('');
    const [active,setActive]=useState(0);
    const [host,setHost]=useState<HTMLElement|null>(null);
    const [position,setPosition]=useState({left:0,top:0,width:0,maxHeight:0});
    const filtered=options.filter(o=>`${o.label} ${o.value} ${o.group??""} ${o.keywords??""}`.toLowerCase().includes(query.trim().toLowerCase()));
    const index=Math.min(active,Math.max(0,filtered.length-1));
    function show(){
        const el=trigger.current; if(!el||disabled)return;
        const rect=el.getBoundingClientRect();
        const width=Math.min(Math.max(rect.width,160),window.innerWidth-12);
        const below=window.innerHeight-rect.bottom-8, above=rect.top-8;
        const groups=options.filter((o,i)=>o.group&&(i===0||options[i-1]?.group!==o.group)).length;
        const height=Math.max(0,Math.min(280,Math.max(below,above),48+Math.max(1,options.length)*(size==='compact'?23:26)+groups*28));
        setPosition({left:Math.max(6,Math.min(rect.left,window.innerWidth-width-6)),top:below>=height?rect.bottom+3:Math.max(6,rect.top-height-3),width,maxHeight:height});
        setHost(el.closest('dialog[open]')??document.body);
        setQuery('');setActive(Math.max(0,options.findIndex(o=>o.value===value)));setOpen(true);
    }
    function close(restore=false){setOpen(false);if(restore)trigger.current?.focus();}
    function choose(option:SearchableSelectOption|undefined){if(option&&!disabled){onChange(option.value);close(true);}}
    useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
    useEffect(()=>{if(!open)return;search.current?.focus();
        const outside=(e:PointerEvent)=>{if(!trigger.current?.contains(e.target as Node)&&!popup.current?.contains(e.target as Node))setOpen(false);};
        const resize=()=>setOpen(false);
        const scroll=(e:Event)=>{if(!popup.current?.contains(e.target as Node))setOpen(false);};
        document.addEventListener('pointerdown',outside);window.addEventListener('resize',resize);window.addEventListener('scroll',scroll,true);
        return()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',resize);window.removeEventListener('scroll',scroll,true);};
    },[open]);
    useEffect(()=>{if(open){const list=popup.current?.querySelector<HTMLElement>('.df-search-options');const row=list?.querySelector('[data-active="true"]');if(list&&row){const a=row.getBoundingClientRect(),b=list.getBoundingClientRect();if(a.top<b.top)list.scrollTop-=b.top-a.top;else if(a.bottom>b.bottom)list.scrollTop+=a.bottom-b.bottom;}}},[open,index,query]);
    return <><button id={id} ref={trigger} type="button" className="df-search-select" data-size={size} disabled={disabled} aria-label={`${label}: ${options.find(o=>o.value===value)?.label??placeholder}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open?listId:undefined} onClick={()=>open?close():show()} onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();show();}}}><span>{options.find(o=>o.value===value)?.label??placeholder}</span><ChevronDown aria-hidden="true" size={14}/></button>
    {open&&!disabled&&host&&createPortal(<div ref={popup} className="df-search-popup" data-size={size} style={position} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)&&e.relatedTarget!==trigger.current)close();}}>
        <div className="df-search-field"><Search size={14} aria-hidden="true"/><input ref={search} role="combobox" aria-label={`Search ${label}`} aria-expanded="true" aria-controls={listId} aria-autocomplete="list" aria-activedescendant={filtered.length?`${uid}-option-${index}`:undefined} placeholder="Search…" value={query} onChange={e=>{setQuery(e.target.value);setActive(0);}} onKeyDown={e=>{switch(e.key){case 'Escape':e.preventDefault();e.stopPropagation();close(true);break;case 'ArrowDown':case 'ArrowUp':e.preventDefault();setActive(Math.max(0,Math.min(filtered.length-1,index+(e.key==='ArrowDown'?1:-1))));break;case 'Enter':e.preventDefault();choose(filtered[index]);break;case 'Tab':close(true);break;}}}/></div>
        <div id={listId} role="listbox" aria-label={label} className="df-search-options">{filtered.length?filtered.map((o,i)=><div key={o.value}>{o.group&&(i===0||filtered[i-1]?.group!==o.group)&&<div className="df-search-group" role="presentation">{o.group}</div>}<div id={`${uid}-option-${i}`} role="option" aria-selected={o.value===value} data-active={i===index} onPointerMove={()=>setActive(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(o)}><span>{o.label}</span>{o.value===value&&<Check size={14} aria-hidden="true"/>}</div></div>):<div className="df-search-empty">No matching options</div>}</div>
    </div>,host)}</>;
}
