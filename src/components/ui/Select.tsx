import { useEffect, useId, useRef, useState, forwardRef, type SelectHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import './controls.css';
import { cn } from '../../lib/utils';

interface CompactOption<T extends string> { value: T; label: string }
function CompactSelect<T extends string>({label,value,options,onChange,disabled=false}: {label:string;value:T;options:readonly CompactOption<T>[];onChange:(value:T)=>void;disabled?:boolean}) {
    const uid=useId();
    const trigger=useRef<HTMLButtonElement>(null);
    const menu=useRef<HTMLDivElement>(null);
    const [open,setOpen]=useState(false);
    const [host,setHost]=useState<HTMLElement|null>(null);
    const [position,setPosition]=useState({left:0,top:0,width:0,maxHeight:0});
    const [active,setActive]=useState(0);
    function show(){
        const el=trigger.current;
        const rect=el?.getBoundingClientRect();
        if(!el||!rect||disabled||!options.length)return;
        setHost(el.closest('dialog[open]')??document.body);
        const width=Math.min(Math.max(rect.width,120),window.innerWidth-8);
        const below=window.innerHeight-rect.bottom-6;
        const above=rect.top-6;
        const height=Math.max(0,Math.min(280,Math.max(below,above),options.length*23+12));
        setPosition({left:Math.max(4,Math.min(rect.left,window.innerWidth-width-4)),top:below>=height?rect.bottom+2:rect.top-height-2,width,maxHeight:height});
        setActive(Math.max(0,options.findIndex(o=>o.value===value)));setOpen(true);
    }
    useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
    useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!trigger.current?.contains(e.target as Node)&&!menu.current?.contains(e.target as Node))setOpen(false);};const close=(e:Event)=>{if(!menu.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',outside);window.addEventListener('resize',close);window.addEventListener('scroll',close,true);return()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',close);window.removeEventListener('scroll',close,true);};},[open]);
    useEffect(()=>{if(open){const list=menu.current;const row=list?.children[active];if(list&&row){const a=row.getBoundingClientRect(),b=list.getBoundingClientRect();if(a.top<b.top)list.scrollTop-=b.top-a.top;else if(a.bottom>b.bottom)list.scrollTop+=a.bottom-b.bottom;}}},[open,active]);
    function choose(index:number){const option=options[index];if(option&&!disabled)onChange(option.value);setOpen(false);trigger.current?.focus();}
    return <><button ref={trigger} type="button" className="df-compact-select" aria-label={`${label}: ${options.find(o=>o.value===value)?.label??value}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open?`${uid}-list`:undefined} disabled={disabled} onClick={()=>open?setOpen(false):show()} onBlur={e=>{if(!menu.current?.contains(e.relatedTarget))setOpen(false);}} onKeyDown={e=>{if(e.key==='Escape'){if(open){setOpen(false);e.preventDefault();e.stopPropagation();}}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!open)show();else setActive(i=>Math.max(0,Math.min(options.length-1,i+(e.key==='ArrowDown'?1:-1))));}else if(open&&(e.key==='Home'||e.key==='End')){e.preventDefault();setActive(e.key==='Home'?0:options.length-1);}else if(open&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose(active);}else if(open&&e.key==='Tab')setOpen(false);}}><span>{options.find(o=>o.value===value)?.label??value}</span><ChevronDown size={12} aria-hidden="true"/></button>{open&&!disabled&&host&&createPortal(<div ref={menu} id={`${uid}-list`} role="listbox" aria-label={label} className="df-compact-menu" style={position} onScroll={e=>e.stopPropagation()}>{options.map((o,i)=><div key={o.value} role="option" aria-selected={o.value===value} data-active={i===active} onPointerMove={()=>setActive(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(i)}><span>{o.label}</span>{o.value===value&&<Check size={12} aria-hidden="true"/>}</div>)}</div>,host)}</>;
}

type NativeSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { size?: number | 'default' };
type CompactSelectProps = { size: 'compact'; label: string; value: string; options: readonly CompactOption<string>[]; onChange: (value: string) => void; disabled?: boolean };
export const Select = forwardRef<HTMLSelectElement, NativeSelectProps | CompactSelectProps>(function Select(props, ref) {
    if (props.size === 'compact') {
        const { size: _size, ...compact } = props;
        return <CompactSelect {...compact} />;
    }
    const { className, size, ...native } = props;
    return <select ref={ref} className={cn('df-native-select', className)} size={typeof size === 'number' ? size : undefined} {...native} />;
});
