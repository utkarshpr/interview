import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PencilLine, X } from 'lucide-react';
import './note-modal.css';

// Bold and inline code only. Everything stays a React text node, so note text is never treated as HTML.
const inline = (text) => text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, index) => (
  part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong>
    : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? <code key={index}>{part.slice(1, -1)}</code>
      : part
));

// The small slice of Markdown that study notes use: headings, lists, code fences and paragraphs.
function Preview({ text }) {
  const blocks = [];
  let code = null, list = null;
  text.split('\n').forEach((line, index) => {
    if (line.trim().startsWith('```')) {
      if (code) { blocks.push(<pre key={index}>{code.join('\n')}</pre>); code = null; } else code = [];
      list = null;
      return;
    }
    if (code) { code.push(line); return; }
    const bullet = line.match(/^\s*([-*]|\d+\.)\s+(.*)$/);
    if (bullet) {
      const ordered = /\d/.test(bullet[1]);
      if (!list || list.ordered !== ordered) { list = { ordered, rows: [], key: index }; blocks.push(list); }
      list.rows.push(<li key={index}>{inline(bullet[2])}</li>);
      return;
    }
    list = null;
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) blocks.push(<h3 key={index} data-level={heading[1].length}>{inline(heading[2])}</h3>);
    else if (line.trim()) blocks.push(<p key={index}>{inline(line)}</p>);
  });
  if (code) blocks.push(<pre key="open-code">{code.join('\n')}</pre>);
  return blocks.map((block) => block.rows ? (block.ordered ? <ol key={block.key}>{block.rows}</ol> : <ul key={block.key}>{block.rows}</ul>) : block);
}

export function ItemNote({ label, value, onChange, placeholder = 'Add a note, example, or answer outline…' }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('edit');
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', onKey); };
  }, [open]);
  const show = () => { setMode(value ? 'view' : 'edit'); setOpen(true); };
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  return <>
    <button type="button" className={`note-toggle${value ? ' note-toggle--has' : ''}`} aria-haspopup="dialog" onClick={show}><PencilLine size={13}/><span>{value ? 'Note' : 'Add note'}</span></button>
    {open && createPortal(<div className="note-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="note-modal" role="dialog" aria-modal="true" aria-label={`Note for ${label}`}>
        <header><h2>{label}</h2><button type="button" onClick={() => setOpen(false)} aria-label="Close note"><X size={18}/></button></header>
        <div className="note-tabs" role="group" aria-label="Note mode">
          <button type="button" aria-pressed={mode === 'view'} onClick={() => setMode('view')}>View</button>
          <button type="button" aria-pressed={mode === 'edit'} onClick={() => setMode('edit')}>Edit</button>
        </div>
        {mode === 'edit'
          ? <textarea autoFocus aria-label={`Notes for ${label}`} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)}/>
          : <div className="note-preview">{value.trim() ? <Preview text={value}/> : <p>No note yet. Switch to Edit to write one.</p>}</div>}
        <footer><small>{words} words · saved automatically</small><button type="button" onClick={() => setOpen(false)}>Done</button></footer>
      </section>
    </div>, document.querySelector('.app-shell') || document.body)}
  </>;
}
