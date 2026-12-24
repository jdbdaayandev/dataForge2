import { useEffect, useRef, useState } from 'react';
import { UserRound, Settings, Info } from 'lucide-react';
import { useCommands } from '../../commands/CommandContext';
import './profile.css';

export default function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { execute, enabled } = useCommands();
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && open) { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key); };
  }, [open]);
  return <div ref={ref} className="df-profile">
    <button ref={trigger} type="button" className="df-profile-trigger" title="Profile" aria-label="Profile" aria-expanded={open} onClick={() => setOpen(v => !v)}><UserRound size={18}/></button>
    {open && <div className="df-profile-panel" aria-label="Profile options">
      <div className="df-profile-heading">Profile</div>
      <button disabled={!enabled('view.appearance')} onClick={() => { setOpen(false); void execute('view.appearance'); }}><Settings size={15}/>Settings</button>
      <button disabled={!enabled('help.about')} onClick={() => { setOpen(false); void execute('help.about'); }}><Info size={15}/>About DataForge</button>
    </div>}
  </div>;
}
