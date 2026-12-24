import { Button } from "../ui/Button";
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useCommands } from '../../commands/CommandContext';
import type { CommandId } from '../../commands/registry';
export type ToolbarAction = { icon: LucideIcon; label: string; id: CommandId };
export default function ToolbarGroup({label, actions}: {label: string; actions: ToolbarAction[]}) {
  const {enabled, execute} = useCommands();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return <div ref={root} className="df-toolbar-group" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} onKeyDown={e => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); trigger.current?.focus(); }
    if (open && ['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
      const items = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('.df-toolbar-menu button:not(:disabled)') ?? []);
      if (!items.length) return;
      e.preventDefault(); const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length-1 : e.key === 'ArrowDown' ? (i+1)%items.length : (i <= 0 ? items.length-1 : i-1)]?.focus();
    }
  }}>
    <div className="df-toolbar-actions">{actions.map(({icon: Icon,label,id}) => <Button variant="ghost" key={id} type="button" className="toolbar-button h-11 min-w-[58px] flex-col gap-1 px-2 text-[11px] font-normal [&_svg]:size-5" disabled={!enabled(id)} title={enabled(id) ? label : `${label} — unavailable`} aria-label={label} onClick={() => void execute(id)}><Icon size={23} strokeWidth={1.6}/><span>{label}</span></Button>)}</div>
    {actions.length > 1 && <><Button variant="ghost" ref={trigger} type="button" className="df-toolbar-trigger h-8 w-5 p-0" aria-label={`${label} commands`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(v => !v)}><ChevronDown size={14}/></Button>{open && <div id={id} className="df-toolbar-menu" aria-label={label}><div className="menu-label">{label}</div>{actions.map(({icon: Icon,label,id}) => <Button variant="ghost" key={id} type="button" disabled={!enabled(id)} onClick={() => {setOpen(false); trigger.current?.focus(); void execute(id);}}><Icon size={15}/>{label}</Button>)}</div>}</>}
  </div>;
}
