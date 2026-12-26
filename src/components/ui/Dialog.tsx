import './controls.css';
import './dialog-size.css';
import { useEffect,useRef,useId,type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './IconButton';
export function Dialog({open,onClose,title,children,footer,icon,size="default"}:{open:boolean;onClose:()=>void;title:string;children:ReactNode;footer?:ReactNode;icon?:ReactNode;size?:"default"|"compact"|"wide"|"workspace"}){
 const ref=useRef<HTMLDialogElement>(null);const id=useId();
 useEffect(()=>{const el=ref.current;if(!el)return;if(open&&!el.open)el.showModal();else if(!open&&el.open)el.close();},[open]);
 return <dialog ref={ref} aria-labelledby={id} onCancel={e=>{e.preventDefault();onClose();}} className="df-dialog" data-size={size}><header className="df-dialog-header"><strong id={id} className="text-sm">{icon&&<span className="df-dialog-title-icon" aria-hidden="true">{icon}</span>}{title}</strong><IconButton label="Close" onClick={onClose}><X/></IconButton></header><div className="df-dialog-body">{children}</div>{footer&&<footer className="df-dialog-footer">{footer}</footer>}</dialog>;
}
