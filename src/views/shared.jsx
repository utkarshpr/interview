import { useEffect, useState } from 'react';

export const fmt = new Intl.NumberFormat('en');

export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;

export function Icon({ name, size = 18 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  const paths = {
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.4 4.4"/></>,
    check: <><path d="m5 12.5 4.2 4.2L19.5 6.5"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20"/></>,
    arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
    chevron: <path d="m7 9 5 5 5-5"/>,
    reset: <><path d="M3.5 11a8.5 8.5 0 1 1 2.4 6"/><path d="M3.5 4.5V11H10"/></>,
    user: <><circle cx="12" cy="8" r="3.3"/><path d="M5 20a7 7 0 0 1 14 0"/></>,
    close: <><path d="m6 6 12 12M18 6 6 18"/></>,
    spark: <><path d="m12 3 1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
  };
  return <svg {...common}>{paths[name] || paths.grid}</svg>;
}

export function ProgressBar({ value, muted = false }) {
  return <div className={`progress-track${muted ? ' progress-track--muted' : ''}`}><span style={{ width: `${value}%` }} /></div>;
}

export function CountUp({ value, duration = 900 }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(value); return undefined; }
    let frame; const start = performance.now(); const from = 0;
    const tick = (now) => { const t = Math.min(1, (now - start) / duration); setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - t, 3)))); if (t < 1) frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return shown;
}

export function getStats(section, completed) {
  const total = section.topics.reduce((sum, topic) => sum + topic.items.length, 0);
  const done = section.topics.reduce((sum, topic) => sum + topic.items.filter((item) => completed.has(item.id)).length, 0);
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function cleanHeading(title) {
  return title.replace(/^\d+(?:\.\d+)*[.)]?\s*/, '').replace(/^[A-D]\.\s*/, '').trim();
}
