import { editorActions, loadEditorBindings, saveEditorBindings, defaultEditorBindings, type EditorBindings } from './editor-shortcuts';
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
  const [bindings, setBindings] = useState(loadEditorBindings);
  const [bindingError, setBindingError] = useState('');
  const updateBindings = (next: EditorBindings) => { try { saveEditorBindings(next); setBindings(next); setBindingError(''); } catch { setBindingError('Unable to save keyboard shortcuts.'); } };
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
  useLayoutEffect(() => {
    const blocked = () => modalOpen || shortcutOpen || !!document.querySelector('dialog[open], [aria-modal="true"]:not(.monaco-editor *)');
    const reserved = (id: CommandId) => {
      if (!blocked() && !lock.current && available[id]) void execute(id);
    };
    const editorCommand = (event: Event) => {
      const id = (event as CustomEvent<unknown>).detail;
      if (id === 'help.shortcuts' || id === 'command.palette') reserved(id);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      const reservedId = matchesShortcut(event, 'F1') ? 'help.shortcuts' : matchesShortcut(event, 'Ctrl+Shift+P') ? 'command.palette' : null;
      if (reservedId) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (!event.repeat) reserved(reservedId);
        return;
      }
      if (event.defaultPrevented || blocked()) return;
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
    window.addEventListener('hexora:editor-app-command', editorCommand);
    return () => { window.removeEventListener('keydown', keydown, true); window.removeEventListener('hexora:editor-app-command', editorCommand); };
  });
  const close = () => setShortcutOpen(false);
  const visible = commands.filter(c => c.shortcut && `${c.label} ${c.shortcut}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return <Context.Provider value={{enabled, execute, busy, error, clearError: () => setError('')}}>{children}
    {shortcutOpen && <Dialog open title="Keyboard shortcuts" onClose={close} footer={<Button onClick={close}>Close</Button>}>
      <div className="hex-shortcuts"><input autoFocus aria-label="Filter keyboard shortcuts" placeholder="Search shortcuts..." value={filter} onChange={e=>setFilter(e.target.value)}/>
      <div className="hex-shortcuts-list">{visible.length ? visible.map(c=><div className="hex-shortcut-row" key={c.id}><span>{c.label}</span><span className="hex-shortcut-keys">{c.shortcut!.split('+').map((key,i)=><kbd key={i}>{key}</kbd>)}</span></div>) : <p>No matching shortcuts.</p>}</div>
      <p>Some shortcuts require an active tab or connection.</p>
      <strong>SQL editor shortcuts</strong>
      {editorActions.filter(a=>`${a.label} ${bindings[a.id]}`.toLowerCase().includes(filter.trim().toLowerCase())).map(a=><label className="hex-shortcut-row" key={a.id}><span>{a.label}</span><select aria-label={a.label} value={bindings[a.id]} onChange={e=>updateBindings({...bindings,[a.id]:e.target.value})}>{a.options.map(option=><option key={option}>{option}</option>)}</select></label>)}
      {bindingError && <p role="alert">{bindingError}</p>}
      <Button onClick={()=>updateBindings(defaultEditorBindings())}>Reset editor shortcuts</Button>
      <p>Editor shortcuts apply while SQL text has focus. Find, replace, autocomplete and comments use Monaco defaults.</p></div>
    </Dialog>}
  </Context.Provider>;
}
