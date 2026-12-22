import { useEffect, useMemo, useState } from 'react';
import { fmt, Icon } from './shared.jsx';

export function CommandPalette({ catalog, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const index = useMemo(() => catalog.sections.flatMap((section) => section.topics.flatMap((topic) => [
    { key:`t-${topic.id}`, label:topic.title, hint:section.title, kind:'Topic', sectionId:section.id, topicId:topic.id, hay:`${topic.title} ${section.title}`.toLowerCase() },
    ...topic.items.map((item) => ({ key:item.id, label:item.text, hint:`${topic.title} · ${section.title}`, kind:item.kind || 'Item', sectionId:section.id, topicId:topic.id, hay:`${item.text} ${topic.title}`.toLowerCase() })),
  ])), [catalog]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/);
    const out = [];
    for (const entry of index) {
      if (!tokens.every((token) => entry.hay.includes(token))) continue;
      const score = (entry.label.toLowerCase().startsWith(q) ? 0 : entry.hay.includes(q) ? 1 : 2) + (entry.kind === 'Topic' ? 0 : .5);
      out.push({ entry, score });
    }
    return out.sort((a, b) => a.score - b.score).slice(0, 30).map((row) => row.entry);
  }, [query, index]);
  useEffect(() => setActive(0), [query]);
  const onKey = (event) => {
    if (event.key === 'Escape') onClose();
    else if (event.key === 'ArrowDown') { event.preventDefault(); setActive((value) => Math.min(value + 1, results.length - 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((value) => Math.max(value - 1, 0)); }
    else if (event.key === 'Enter' && results[active]) onPick(results[active]);
  };
  return <div className="palette-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="palette" role="dialog" aria-label="Search everything" onKeyDown={onKey}>
      <label className="palette-input"><Icon name="search" size={18}/><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search all topics and questions…" aria-label="Search all topics and questions"/><kbd>Esc</kbd></label>
      <div className="palette-results" role="listbox">
        {!query.trim() && <p className="palette-empty">Type to search {fmt.format(index.length)} topics and items.</p>}
        {query.trim() && !results.length && <p className="palette-empty">No matches for “{query}”.</p>}
        {results.map((entry, position) => <button key={entry.key} role="option" aria-selected={position === active} className={`palette-row${position === active ? ' is-active' : ''}`} onMouseEnter={() => setActive(position)} onClick={() => onPick(entry)}>
          <span className="palette-kind">{entry.kind}</span><span className="palette-text"><strong>{entry.label}</strong><small>{entry.hint}</small></span>
        </button>)}
      </div>
    </div>
  </div>;
}
