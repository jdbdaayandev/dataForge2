/** Summarize visible wait edges, deduplicating repeated locks between transactions. */
export function blockingSummary(rows: string[][]) {
 const waiting = new Set<string>();
 const byBlocker = new Map<string, Set<string>>();
 for (const [waiter, blocker] of rows) {
  if (!waiter || !blocker || waiter === '—' || blocker === '—') continue;
  waiting.add(waiter);
  const set = byBlocker.get(blocker) ?? new Set<string>();
  set.add(waiter); byBlocker.set(blocker, set);
 }
 const ranked = [...byBlocker].map(([id, set]) => ({id, count:set.size})).sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id));
 return {waiting:waiting.size, blockers:byBlocker.size, edges:ranked.reduce((n,r)=>n+r.count,0), top:ranked[0]??null};
}
/** Best-effort parsing of the English InnoDB engine report; raw report remains available. */
export function deadlockSummary(raw: string) {
 const start = raw.search(/^LATEST DETECTED DEADLOCK\s*$/m);
 if (start < 0) return {found:false, transactions:0, victim:null, section:''};
 const tail=raw.slice(start);
 const end=tail.search(/^TRANSACTIONS\s*$/m);
 const section=(end<0?tail:tail.slice(0,end)).trim();
 const ids=new Set([...section.matchAll(/^\*\*\*\s*\((\d+)\)\s*TRANSACTION:/gm)].map(m=>m[1]));
 const victim=section.match(/WE ROLL BACK TRANSACTION\s*\((\d+)\)/i)?.[1]??null;
 return {found:true, transactions:ids.size, victim, section};
}
