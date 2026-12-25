import ProfileMenu from "../features/profile/ProfileMenu";
import { Database, FileCode, Network, FileDown, FileUp, Archive, RotateCcw, RefreshCw, History, BookOpen, PanelLeft, Settings, Info, Search } from "lucide-react";
import ToolbarGroup from "../components/toolbar/ToolbarGroup";
import "../styles/toolbar.css";
import { IconButton } from "../components/ui/IconButton";

import { useCommands } from "../commands/CommandContext";
import type { CommandId } from "../commands/registry";
const groups = [
  [{ icon: Database, label: "Connection", id: "connection.new" as CommandId }],
  [{ icon: FileCode, label: "Query", id: "query.new" as CommandId }, { icon: Network, label: "Model", id: "model.new" as CommandId }],
  [{ icon: FileUp, label: "Import", id: "data.import" as CommandId }, { icon: FileDown, label: "Export", id: "data.export" as CommandId }, { icon: Archive, label: "Backup", id: "database.backup" as CommandId }, { icon: RotateCcw, label: "Restore", id: "database.restore" as CommandId }],
  [{ icon: RefreshCw, label: "Refresh", id: "database.refresh" as CommandId }, { icon: History, label: "History", id: "query.history" as CommandId }, { icon: BookOpen, label: "Saved SQL", id: "query.saved" as CommandId }],
];
type Props = { sidebarVisible: boolean };
export default function Toolbar({sidebarVisible}: Props) {
  const {enabled, execute} = useCommands();
  return <div className="toolbar df-advanced-toolbar" role="toolbar" aria-label="Main toolbar">
    <div className="toolbar-groups">
      {groups.map((group,index) => <ToolbarGroup key={index} label={["Connections", "Workspace", "Data tools", "Utilities"][index]} actions={group}/>)}
    </div>
    <div className="toolbar-accessories">
      <IconButton label="Toggle sidebar (Ctrl+B)" aria-pressed={sidebarVisible} className={sidebarVisible ? "bg-accent text-accent-foreground" : undefined} disabled={!enabled("view.sidebar")} onClick={() => void execute("view.sidebar")}><PanelLeft/></IconButton>
      <IconButton label="Command Palette (Ctrl+K)" disabled={!enabled("command.palette")} onClick={() => void execute("command.palette")}><Search/></IconButton>
      <IconButton label="Settings (Ctrl+,)" disabled={!enabled("view.appearance")} onClick={() => void execute("view.appearance")}><Settings/></IconButton>
      <IconButton label="About DataForge" disabled={!enabled("help.about")} onClick={() => void execute("help.about")}><Info/></IconButton>
      <ProfileMenu/>
    </div>
  </div>;
}
