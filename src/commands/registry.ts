export const commandDefinitions = [
  { id: 'connection.new', label: 'New Connection', shortcut: 'Ctrl+Shift+N' },
  { id: 'query.new', label: 'New Query', shortcut: 'Ctrl+T' },
  { id: 'tab.close', label: 'Close Tab', shortcut: 'Ctrl+W' },
  { id: 'tab.closeOthers', label: 'Close Other Tabs' },
  { id: 'tab.closeAll', label: 'Close All Tabs', shortcut: 'Ctrl+Shift+W' },
  { id: 'tab.next', label: 'Next Tab', shortcut: 'Ctrl+Tab' },
  { id: 'tab.previous', label: 'Previous Tab', shortcut: 'Ctrl+Shift+Tab' },
  { id: 'tab.home', label: 'Home Tab', shortcut: 'Ctrl+Shift+H' },
  { id: 'query.builder', label: 'Visual Query Builder' },
  { id: 'model.new', label: 'Database Model' },
  { id: 'data.import', label: 'Import' },
  { id: 'data.export', label: 'Export' },
  { id: 'database.backup', label: 'Backup' },
  { id: 'database.restore', label: 'Restore' },
  { id: 'database.compare', label: 'Structure Comparison' },
  { id: 'database.administration', label: 'Database Administration' },
  { id: 'database.refresh', label: 'Refresh' },
  { id: 'query.history', label: 'History' },
  { id: 'query.saved', label: 'Saved SQL' },
  { id: 'view.sidebar', label: 'Show sidebar', shortcut: 'Ctrl+B' },
  { id: 'view.appearance', label: 'Settings', shortcut: 'Ctrl+,' },
  { id: 'help.shortcuts', label: 'Keyboard Shortcuts', shortcut: 'F1' },
  { id: 'help.about', label: 'About Hexora' },
  { id: 'window.minimize', label: 'Minimize' },
  { id: 'window.maximize', label: 'Maximize / Restore' },
  { id: 'window.exit', label: 'Exit' },
  { id: 'command.palette', label: 'Command Palette', shortcut: 'Ctrl+Shift+P' },
] as const satisfies readonly {id: string; label: string; shortcut?: string}[];
export type CommandId = typeof commandDefinitions[number]['id'];
export type CommandDefinition = {id: CommandId; label: string; shortcut?: string};
export type CommandHandler = () => void | Promise<void>;
export type CommandHandlers = Partial<Record<CommandId, CommandHandler>>;
export const commands: readonly CommandDefinition[] = commandDefinitions;
export function matchesShortcut(event: Pick<KeyboardEvent,'key'|'ctrlKey'|'metaKey'|'altKey'|'shiftKey'>, shortcut: string) {
  const parts = shortcut.toLowerCase().split('+');
  const key = parts.pop();
  return (event.ctrlKey || event.metaKey) === parts.includes('ctrl') && event.altKey === parts.includes('alt') && event.shiftKey === parts.includes('shift') && event.key.toLowerCase() === key;
}
