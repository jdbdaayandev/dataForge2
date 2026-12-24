export const commandDefinitions = [
  { id: 'connection.new', label: 'New Connection' },
  { id: 'query.new', label: 'New Query' },
  { id: 'tab.close', label: 'Close Tab' },
  { id: 'tab.closeOthers', label: 'Close Other Tabs' },
  { id: 'tab.closeAll', label: 'Close All Tabs' },
  { id: 'tab.next', label: 'Next Tab' },
  { id: 'model.new', label: 'Model' },
  { id: 'data.import', label: 'Import' },
  { id: 'data.export', label: 'Export' },
  { id: 'database.backup', label: 'Backup' },
  { id: 'database.restore', label: 'Restore' },
  { id: 'database.refresh', label: 'Refresh' },
  { id: 'query.history', label: 'History' },
  { id: 'query.saved', label: 'Saved SQL' },
  { id: 'view.sidebar', label: 'Show sidebar', shortcut: 'Ctrl+B' },
  { id: 'view.appearance', label: 'Settings', shortcut: 'Ctrl+,' },
  { id: 'help.about', label: 'About DataForge' },
  { id: 'window.minimize', label: 'Minimize' },
  { id: 'window.maximize', label: 'Maximize / Restore' },
  { id: 'window.exit', label: 'Exit' },
  { id: 'command.palette', label: 'Command Palette', shortcut: 'Ctrl+K' },
] as const satisfies readonly {id: string; label: string; shortcut?: string}[];
export type CommandId = typeof commandDefinitions[number]['id'];
export type CommandDefinition = {id: CommandId; label: string; shortcut?: string};
export type CommandHandler = () => void | Promise<void>;
export type CommandHandlers = Partial<Record<CommandId, CommandHandler>>;
export const commands: readonly CommandDefinition[] = commandDefinitions;
export function matchesShortcut(event: Pick<KeyboardEvent,'key'|'ctrlKey'|'metaKey'|'altKey'|'shiftKey'>, shortcut: string) {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === shortcut.slice(5).toLowerCase();
}
