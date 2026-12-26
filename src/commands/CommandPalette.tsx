import { Input, Button } from '../components/ui';
import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { commands, type CommandId } from './registry';
import { useCommands } from './CommandContext';
import './command-palette.css';
const storageKey = 'hexora.command.recent.v1';
function recent(): CommandId[] {
  try { const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]'); return Array.isArray(raw) ? raw.filter((id): id is CommandId => commands.some(c => c.id === id)).slice(0, 8) : []; } catch { return []; }
}
export function scoreCommand(text: string, query: string): number {
  const value = text.toLowerCase(); const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let score = 0;
  for (const term of terms) {
    const direct = value.indexOf(term);
    if (direct >= 0) { score += 100 - Math.min(direct, 80); continue; }
    let pos = -1; let gaps = 0;
    for (const char of term) { const next = value.indexOf(char, pos + 1); if (next < 0) return -1; gaps += next - pos - 1; pos = next; }
    score += Math.max(1, 20 - gaps);
  }
  return score;
}
export default function CommandPalette({close}: {close: () => void}) {
  const {enabled, execute} = useCommands();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [history] = useState(recent);
  const input = useRef<HTMLInputElement>(null);
  const results = commands.filter(c => c.id !== 'command.palette' && enabled(c.id)).map(c => ({...c, score: scoreCommand(`${c.label} ${c.id} ${c.shortcut ?? ''}`, query.replace(/^>\s*/, ''))})).filter(c => c.score >= 0).sort((a,b) => b.score-a.score || (history.includes(a.id)?history.indexOf(a.id):999)-(history.includes(b.id)?history.indexOf(b.id):999));
  const selected = Math.min(index, Math.max(0, results.length-1));
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => { document.getElementById(`command-option-${selected}`)?.scrollIntoView({block:'nearest'}); }, [selected, query]);
  const run = (id: CommandId) => { if (!enabled(id)) return; try {localStorage.setItem(storageKey, JSON.stringify([id,...history.filter(x=>x!==id)].slice(0,8)));} catch { /* optional history */ } close(); void execute(id); };
  return <div className="command-palette">
    <div className="command-search"><Search size={17}/><Input ref={input} aria-label="Search commands" role="combobox" aria-expanded={true} aria-controls="hex-command-results" aria-activedescendant={results.length?`command-option-${selected}`:undefined} autoComplete="off" placeholder="Type a command..." value={query} onChange={e=>{setQuery(e.target.value);setIndex(0);}} onKeyDown={e=>{
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setIndex(Math.max(0,Math.min(results.length-1,selected+(e.key==='ArrowDown'?1:-1))));}
      if(e.key==='Enter'&&results[selected]){e.preventDefault();run(results[selected].id);}
    }}/></div>
    <div className="hex-command-caption">{query.trim()?'Search results':'Available commands'}</div>
    <div className="command-results" id="hex-command-results" role="listbox">{results.length?results.map((c,i)=><Button variant="ghost" role="option" aria-selected={i===selected} tabIndex={-1} id={`command-option-${i}`} key={c.id} className={i===selected?'selected':''} onMouseDown={e=>e.preventDefault()} onMouseEnter={()=>setIndex(i)} onClick={()=>run(c.id)}><span>{c.label}</span>{!query.trim()&&history.includes(c.id)&&<small className="hex-command-recent">Recent</small>}<kbd>{c.shortcut}</kbd></Button>):<p>No matching available commands.</p>}</div>
    <div className="command-hint">↑ ↓ Navigate · Enter Run · Esc Close</div>
  </div>;
}
