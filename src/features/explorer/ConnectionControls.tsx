import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';

type Option<T extends string> = { value: T; label: string };
export function ConnectionSelect<T extends string>({ id, value, options, onChange, disabled, label = "TLS mode" }: { id: string; value: T; options: readonly Option<T>[]; onChange: (value: T) => void; disabled?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = Math.max(0, options.findIndex(option => option.value === value));
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${index}`)?.scrollIntoView({block:'nearest'});
  }, [open, id, index]);
  const choose = (i: number) => { if (!options[i]) return; onChange(options[i].value); setOpen(false); trigger.current?.focus(); };
  function key(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); return; }
    if (event.key === 'Tab') { setOpen(false); return; }
    if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();
      if (!open) { setOpen(true); setIndex(selected); return; }
      setIndex(i => event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (i + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    } else if (open && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); choose(index); }
  }
  return <div className="df-connection-select" ref={root} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
    <button ref={trigger} id={id} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open ? `${id}-option-${index}` : undefined} disabled={disabled} className="df-connection-select-trigger" onKeyDown={key} onClick={() => { setIndex(selected); setOpen(v => !v); }}><span>{options[selected]?.label}</span><ChevronDown size={15} className={open ? 'is-open' : ''}/></button>
    {open && <div id={`${id}-options`} role="listbox" aria-label={label} className="df-connection-options">{options.map((option,i) => <div key={option.value} id={`${id}-option-${i}`} role="option" aria-selected={value === option.value} className={`df-connection-option ${index === i ? 'is-focused' : ''}`} onPointerMove={() => setIndex(i)} onMouseDown={e => e.preventDefault()} onClick={() => choose(i)}><span>{option.label}</span>{value === option.value && <Check size={15}/>}</div>)}</div>}
  </div>;
}
export function ConnectionCheckbox({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <label className="df-connection-checkbox"><span className="df-connection-checkbox-control"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/><span aria-hidden="true" className="df-connection-checkbox-box"><Check size={12} strokeWidth={3}/></span></span><span>{label}</span></label>;
}
