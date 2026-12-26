import type { ReactNode } from 'react';
import { Minus, Square, X, Search } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useCommands } from '../commands/CommandContext';
import './titlebar-menu.css';

export default function TitleBar({ children, modalOpen = false }: { children?: ReactNode; modalOpen?: boolean }) {
  const { enabled, execute } = useCommands();
  return <header className="titlebar hex-integrated-titlebar">
    <div className="hex-title-left">
      <div className="title-brand" data-tauri-drag-region><BrandLogo size={24}/></div>
      {children}
    </div>
    <div className="hex-title-center" data-tauri-drag-region>
      <button type="button" className="hex-palette-launcher" aria-label="Open command palette" title="Command Palette (Ctrl+Shift+P)" disabled={modalOpen || !enabled('command.palette')} onClick={() => void execute('command.palette')}>
        <Search size={14}/><span>Search commands</span><kbd>Ctrl+Shift+P</kbd>
      </button>
    </div>
    <div className="hex-title-right" data-tauri-drag-region>
      <div className="window-buttons">
        <button type="button" aria-label="Minimize" disabled={!enabled('window.minimize')} onClick={()=>void execute('window.minimize')}><Minus size={15}/></button>
        <button type="button" aria-label="Maximize or restore" disabled={!enabled('window.maximize')} onClick={()=>void execute('window.maximize')}><Square size={13}/></button>
        <button type="button" className="window-close" aria-label="Close" disabled={!enabled('window.exit')} onClick={()=>void execute('window.exit')}><X size={16}/></button>
      </div>
    </div>
  </header>;
}
