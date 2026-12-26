import { forwardRef, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, type ButtonProps } from './Button';
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonProps,'size'> & {label:string}>(function IconButton({label,variant='ghost',title,onMouseEnter,onMouseLeave,onFocus,onBlur,onKeyDown,onClick,...props},ref){
 const [anchor,setAnchor]=useState<DOMRect|null>(null);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const tip=useRef<HTMLDivElement>(null);
 function hide(){if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}setAnchor(null);}
 function show(el:HTMLButtonElement,delay:number){hide();timer.current=setTimeout(()=>{timer.current=null;if(el.isConnected&&!el.disabled)setAnchor(el.getBoundingClientRect());},delay);}
 useEffect(()=>()=>{if(timer.current!==null)clearTimeout(timer.current);},[]);
 useEffect(()=>{if(!anchor)return;const close=()=>setAnchor(null);const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};window.addEventListener('resize',close);window.addEventListener('scroll',close,true);window.addEventListener('keydown',key);return()=>{window.removeEventListener('resize',close);window.removeEventListener('scroll',close,true);window.removeEventListener('keydown',key);};},[anchor]);
 useEffect(()=>{if(!anchor||!tip.current)return;const el=tip.current;const w=el.offsetWidth,h=el.offsetHeight;el.style.left=`${Math.max(8,Math.min(window.innerWidth-w-8,anchor.left+(anchor.width-w)/2))}px`;el.style.top=`${anchor.bottom+h+8<=window.innerHeight?anchor.bottom+6:Math.max(8,anchor.top-h-6)}px`;el.style.visibility='visible';},[anchor,label,title]);
 return <><Button {...props} ref={ref} variant={variant} size="icon" aria-label={label} onMouseEnter={e=>{onMouseEnter?.(e);show(e.currentTarget,450);}} onMouseLeave={e=>{onMouseLeave?.(e);hide();}} onFocus={e=>{onFocus?.(e);if(e.currentTarget.matches(':focus-visible'))show(e.currentTarget,0);}} onBlur={e=>{onBlur?.(e);hide();}} onKeyDown={e=>{onKeyDown?.(e);if(e.key==='Escape')hide();}} onClick={e=>{hide();onClick?.(e);}}/>{anchor&&!props.disabled&&!props.loading&&createPortal(<div ref={tip} className="df-control-tooltip" role="tooltip" style={{visibility:'hidden'}}>{title||label}</div>,document.body)}</>;
});
