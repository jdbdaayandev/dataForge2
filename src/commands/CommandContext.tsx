import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { commands, matchesShortcut, type CommandId, type CommandHandlers } from './registry';

type CommandContextValue = { enabled: (id: CommandId) => boolean; execute: (id: CommandId) => Promise<void>; busy: CommandId | null; error: string; clearError: () => void };
const Context = createContext<CommandContextValue | null>(null);
export function useCommands() {
  const value = useContext(Context);
  if (!value) throw new Error('CommandProvider is missing');
  return value;
}
export function CommandProvider({handlers, modalOpen, children}: {handlers: CommandHandlers; modalOpen: boolean; children: ReactNode}) {
  const lock = useRef<CommandId | null>(null);
  const [busy, setBusy] = useState<CommandId | null>(null);
  const [error, setError] = useState('');
  const enabled = (id: CommandId) => !!handlers[id] && !busy;
  const execute = async (id: CommandId) => {
    const handler = handlers[id];
    if (!handler || lock.current) return;
    lock.current = id; setBusy(id); setError('');
    try { await handler(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { lock.current = null; setBusy(null); }
  };
  useEffect(() => {
    const paletteKey = (event: KeyboardEvent) => {
      if (modalOpen || event.repeat || event.isComposing || lock.current || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (matchesShortcut(event, 'Ctrl+Shift+P') && handlers['command.palette']) { event.preventDefault(); event.stopPropagation(); void execute('command.palette'); }
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || modalOpen || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const target = event.target;
      const editing = target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select, [role="textbox"]'));
      const command = commands.find(item => item.shortcut && matchesShortcut(event, item.shortcut));
      if (editing && command && !['query.new', 'tab.close', 'tab.closeAll', 'tab.next', 'tab.previous', 'tab.home'].includes(command.id)) return;
      if (command && handlers[command.id] && !lock.current) { event.preventDefault(); void execute(command.id); }
    };
    window.addEventListener('keydown', paletteKey, true);
    window.addEventListener('keydown', keydown);
    return () => { window.removeEventListener('keydown', paletteKey, true); window.removeEventListener('keydown', keydown); };
  });
  return <Context.Provider value={{enabled, execute, busy, error, clearError: () => setError('')}}>{children}</Context.Provider>;
}
