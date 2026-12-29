import type {ToolId} from "./tool-registry";
import LicenseDialog from "../features/licensing/LicenseDialog";
import ComparisonDialog from "../features/comparison/ComparisonDialog";
import DataSyncDialog from "../features/comparison/DataSyncDialog";
import "./menu-trigger.css";
import { Button, Separator } from "../components/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import { type Theme } from "../hooks/useTheme";
import { useCommands } from "../commands/CommandContext";
import { commands, type CommandId } from "../commands/registry";

type Props = {onOpenTool:(id:ToolId)=>void;theme: Theme; setTheme: (theme: Theme) => void; sidebarVisible: boolean; connectionNames?: Record<string,string>; };
type Menu = "File" | "Edit" | "View" | "Database" | "Tools" | "Window" | "Help";
const menus: Menu[] = ["File", "Edit", "View", "Database", "Tools", "Window", "Help"];

export default function MenuBar({onOpenTool,sidebarVisible,connectionNames = {}}: Props) {
  const [comparison,setComparison]=useState<"structure"|"data"|null>(null);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [active, setActive] = useState<Menu | null>(null);
  const [submenu, setSubmenu] = useState<string | null>(null);
  const [placement, setPlacement] = useState({left: 0, top: 0});
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setActive(null); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setActive(null); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => { setSubmenu(null); }, [active]);
  const execute = (action: () => void) => { setActive(null); action(); };
  const {enabled, execute: run} = useCommands();
  const item = (id: CommandId, checked = false, label?: string) => { const command = commands.find(c => c.id === id)!; return <Button variant="ghost" disabled={!enabled(id)} onClick={() => execute(() => {void run(id);})}><span>{checked && <Check size={14}/>}</span>{label ?? command.label}{command.shortcut && <kbd>{command.shortcut}</kbd>}</Button>; };
  const group = (label: string, children: ReactNode) => {
    const open = (element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      const width = 224;
      setPlacement({left: rect.right + width <= window.innerWidth ? rect.right - 2 : Math.max(4, rect.left - width + 2), top: Math.max(4, Math.min(rect.top, window.innerHeight - 160))});
      setSubmenu(label);
    };
    return <div className="hex-submenu-anchor" onPointerEnter={event => open(event.currentTarget)}>
      <Button variant="ghost" className="hex-submenu-trigger" aria-haspopup="true" aria-expanded={submenu === label} onClick={event => { if (submenu === label) setSubmenu(null); else open(event.currentTarget.parentElement ?? event.currentTarget); }} onKeyDown={event => {if(event.key === "ArrowRight") {event.preventDefault(); open(event.currentTarget.parentElement ?? event.currentTarget);}}}><span/>{label}<ChevronRight size={13}/></Button>
      {submenu === label && <div className="hex-submenu-popup" style={placement} onKeyDown={event => {if(event.key === "ArrowLeft") {event.stopPropagation(); setSubmenu(null); event.currentTarget.parentElement?.querySelector("button")?.focus();}}}>{children}</div>}
    </div>;
  };
  const actionItem = (label: string, action: () => void) => <Button variant="ghost" onClick={() => execute(action)}><span/>{label}</Button>;
  const tool = (id: ToolId, label: string) => actionItem(label, () => onOpenTool(id));
  return <><nav className="menu-bar relative z-10 flex h-7 shrink-0 items-center border-b border-solid border-border bg-card px-1" aria-label="Application menu" ref={ref}>
    {menus.map(menu => <div className="menu-anchor relative" key={menu}>
      <Button variant="ghost" size="compact" className="hex-menu-trigger" aria-expanded={active === menu} aria-haspopup="true" onClick={() => setActive(current => current === menu ? null : menu)}>{menu}</Button>
      {active === menu && <div className="menu-dropdown" onPointerOver={event => {if (!(event.target as HTMLElement).closest(".hex-submenu-anchor")) setSubmenu(null);}}>
        {menu === "View" ? <>
          {item('view.sidebar', sidebarVisible)}{group("Preferences", <>{item('command.palette')}{item('view.appearance')}</>)}
        </> : menu === "File" ? <>
          {group("Create", <>{item('connection.new')}{item('query.new')}</>)}<Separator className="my-1"/>{item('window.exit')}
        </> : menu === "Window" ? <>
          {group("Tabs", <>{item('query.new')}{item('tab.close')}{item('tab.closeOthers')}{item('tab.closeAll')}</>)}
          {group("Navigation", <>{item('tab.next')}{item('tab.previous')}{item('tab.home')}</>)}
          <Separator className="my-1"/>{item('window.minimize')}{item('window.maximize')}
        </> : menu === "Help" ? <>
          {item('help.shortcuts')}{item('help.about')}{actionItem("License Management", () => setLicenseOpen(true))}
        </> : menu === "Database" ? <>
          {item("database.refresh")}<Separator className="my-1"/>
          {item("database.administration", false, "Administration")}{item("model.new", false, "Model")}
          {group("Backup & Recovery", <>{item("database.backup", false, "Backup")}{item("database.restore", false, "Restore")}</>)}
          {group("Comparison & Sync", <>{actionItem("Structure Comparison", () => setComparison("structure"))}{actionItem("Data Synchronization", () => setComparison("data"))}</>)}
        </> : menu === "Tools" ? <>
          {group("Data Transfer", <>{item("data.import")}{item("data.export")}{tool("migration", "Migration Wizard")}</>)}
          {group("SQL Development", <>{item("query.history")}{item("query.saved")}{item('query.builder')}</>)}
          {group("Data Utilities", <>{tool("generator", "Data Generator")}{tool("anonymization", "Data Anonymization")}</>)}
          {group("Automation", <>{tool("workflow", "Workflow Designer")}{tool("automation", "Automation Management")}</>)}
          {group("Analysis & Security", <>{tool("health", "Database Health")}{tool("indexes", "Smart Index Advisor")}{tool("security", "Security Auditor")}{tool("sensitive", "Sensitive Data Detector")}</>)}
        </> : <Button variant="ghost" disabled><span/>Undo</Button>}

      </div>}
    </div>)}
  </nav>{licenseOpen && <LicenseDialog onClose={() => setLicenseOpen(false)}/>}{comparison==="structure"&&<ComparisonDialog onOpenMigration={()=>onOpenTool("migration")} connectionNames={connectionNames} onClose={()=>setComparison(null)}/>}{comparison==="data"&&<DataSyncDialog connectionNames={connectionNames} onClose={()=>setComparison(null)}/>}</>;
}
