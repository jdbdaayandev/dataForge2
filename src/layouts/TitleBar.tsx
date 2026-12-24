import { Minus, Square, X } from 'lucide-react';
import BrandLogo from "../components/BrandLogo";
import { useCommands } from '../commands/CommandContext';
export default function TitleBar() {
  const { enabled, execute } = useCommands();
  return <header className="titlebar" data-tauri-drag-region>
    <div className="title-brand pointer-events-none"><BrandLogo size={26}/><strong>Data<span>Forge</span></strong><small>Database Management Studio</small></div>
    <div className="title-drag-space" data-tauri-drag-region/>
    <div className="window-buttons">
      <button aria-label="Minimize" disabled={!enabled('window.minimize')} onClick={()=>void execute('window.minimize')}><Minus size={15}/></button>
      <button aria-label="Maximize or restore" disabled={!enabled('window.maximize')} onClick={()=>void execute('window.maximize')}><Square size={13}/></button>
      <button className="window-close" aria-label="Close" disabled={!enabled('window.exit')} onClick={()=>void execute('window.exit')}><X size={16}/></button>
    </div>
  </header>;
}
