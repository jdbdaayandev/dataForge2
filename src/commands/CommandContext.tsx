import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { commands, matchesShortcut, type CommandId, type CommandHandlers } from './registry';
import { Dialog, Button } from '../components/ui';
import './shortcuts.css';

type CommandContextValue = { enabled: (id: CommandId) => boolean; execute: (id: CommandId) => Promise<void>; busy: CommandId | null; error: string; clearError: () => void };
const Context = createContext<CommandContextValue | null>(null);
const workspaceKeys = new Set<CommandId>(['query.new','tab.close','tab.closeAll','tab.next','tab.previous','tab.home','command.palette','help.shortcuts']);
export function useCommands() {
  const value = useContext(Context);
  if (!value) throw new Error('CommandProvider is missing');
  return value;
}
export function CommandProvider({handlers, modalOpen, children}: {handlers: CommandHandlers; modalOpen: boolean; children: ReactNode}) {
  const lock = useRef<CommandId | null>(null);
  const [busy, setBusy] = useState<CommandId | null>(null);
  const [error, setError] = useState('');
  const [shortcutOpen, setShortcutOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const available: CommandHandlers = {...handlers, 'help.shortcuts': () => {setFilter('');setShortcutOpen(true);}};
  const enabled = (id: CommandId) => !!available[id] && !busy;
  const execute = async (id: CommandId) => {
    const handler = available[id];
    if (!handler || lock.current) return;
    lock.current = id; setBusy(id); setError('');
    try { await handler(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { lock.current = null; setBusy(null); }
  };
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || modalOpen || shortcutOpen || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const command = commands.find(item => item.shortcut && matchesShortcut(event, item.shortcut));
      if (!command) return;
      const target = event.target;
      const editing = target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], .monaco-editor');
      if (editing && !workspaceKeys.has(command.id)) return;
      // Reserve recognized application keys even when unavailable, avoiding browser tab actions.
      event.preventDefault(); event.stopPropagation();
      if (!event.repeat && !lock.current && available[command.id]) void execute(command.id);
    };
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  });
  const close = () => setShortcutOpen(false);
  const visible = commands.filter(c => c.shortcut && `${c.label} ${c.shortcut}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return <Context.Provider value={{enabled, execute, busy, error, clearError: () => setError('')}}>{children}
    {shortcutOpen && <Dialog open title="Keyboard shortcuts" onClose={close} footer={<Button onClick={close}>Close</Button>}>
      <div className="hex-shortcuts"><input autoFocus aria-label="Filter keyboard shortcuts" placeholder="Search shortcuts..." value={filter} onChange={e=>setFilter(e.target.value)}/>
      <div className="hex-shortcuts-list">{visible.length ? visible.map(c=><div className="hex-shortcut-row" key={c.id}><span>{c.label}</span><span className="hex-shortcut-keys">{c.shortcut!.split('+').map((key,i)=><kbd key={i}>{key}</kbd>)}</span></div>) : <p>No matching shortcuts.</p>}</div>
      <p>Some shortcuts require an active tab or connection. Editor-specific shortcuts remain separate.</p></div>
    </Dialog>}
  </Context.Provider>;
}
