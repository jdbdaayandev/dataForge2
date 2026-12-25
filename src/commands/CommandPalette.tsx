import { Input, Button } from "../components/ui";
import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { commands, type CommandId } from './registry';
import { useCommands } from './CommandContext';
export default function CommandPalette({close}: {close: () => void}) {
  const {enabled, execute} = useCommands();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = commands.filter(c => c.id !== 'command.palette' && c.id !== 'database.compare' && enabled(c.id) && `${c.label} ${c.id}`.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => { document.getElementById(`command-option-${index}`)?.scrollIntoView({block:'nearest'}); }, [index]);
  const run = (id: CommandId) => { close(); void execute(id); };
  return <div className="command-palette">
    <div className="command-search"><Search size={17}/><Input className="border-0 bg-transparent" ref={input} aria-label="Search commands" placeholder="Type a command..." value={query} onChange={e => {setQuery(e.target.value); setIndex(0);}} onKeyDown={e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {e.preventDefault(); setIndex(i => Math.max(0, Math.min(results.length-1, i + (e.key === 'ArrowDown' ? 1 : -1))));}
      if (e.key === 'Enter' && results[index]) {e.preventDefault(); run(results[index].id);}
    }}/></div>
    <div className="command-results">{results.length ? results.map((c,i) => <Button variant="ghost" id={`command-option-${i}`} key={c.id} className={i === index ? 'selected' : ''} onMouseEnter={() => setIndex(i)} onClick={() => run(c.id)}>{c.label}<kbd>{c.shortcut}</kbd></Button>) : <p>No matching commands.</p>}</div>
    <div className="command-hint">↑ ↓ Navigate · Enter Run · Esc Close</div>
  </div>;
}
