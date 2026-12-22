import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarPlus, Check, ChevronLeft, ChevronRight, Flame, Moon, Palmtree, Pause, RotateCcw, Sunrise, Timer } from 'lucide-react';
import { BLOCK_MINUTES, DEFAULT_END, addDays, buildPlan, calendarFile, dayKey, daysBetween, onBreak, routines, toDate } from './data/studyPlan.js';
import { Elapsed } from './Elapsed.jsx';
import './daily.css';

const STRIVER_SHEET = 'https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet';
const label = (key, options = { weekday: 'long', day: 'numeric', month: 'long' }) => toDate(key).toLocaleDateString('en-GB', options);

export function defaultPlanSettings(completed) {
  const today = dayKey();
  return { startDate: today, endDate: daysBetween(today, DEFAULT_END) >= 30 ? DEFAULT_END : addDays(today, 120), morningTime: '06:00', nightTime: '21:00', doneBefore: [...completed], checks: {} };
}

// Progress of one block on one day: curriculum items plus the fixed routine tasks.
export function blockProgress(day, slot, completed, checks) {
  const fixed = routines(day)[slot];
  const total = day[slot].length + fixed.length;
  const done = day[slot].filter((item) => completed.has(item.id)).length + fixed.filter(([key]) => checks[`${day.date}:${slot}:${key}`]).length;
  return { total, done, percent: total ? Math.round(done / total * 100) : 0 };
}

export function usePlan(catalog, settings) {
  return useMemo(() => buildPlan(catalog, settings), [catalog, settings.startDate, settings.endDate, settings.doneBefore, settings.breaks]);
}

export function studyStreak(sessions, itemData, completed, checks, breaks) {
  const days = new Set(sessions.map((session) => session.date));
  completed.forEach((id) => { if (itemData[id]?.touchedAt) days.add(dayKey(new Date(itemData[id].touchedAt))); });
  Object.entries(checks).forEach(([key, on]) => { if (on) days.add(key.slice(0, 10)); });
  // Holidays neither add to the streak nor break it.
  let cursor = days.has(dayKey()) ? dayKey() : addDays(dayKey(), -1);
  let count = 0;
  while (days.has(cursor) || onBreak(breaks, cursor)) { if (days.has(cursor)) count += 1; cursor = addDays(cursor, -1); }
  return count;
}

function Block({ day, slot, time, completed, checks, onToggle, onCheck, onOpenTopic, onOpenView, session, clock, onStart, onFinish }) {
  const fixed = routines(day)[slot];
  const progress = blockProgress(day, slot, completed, checks);
  const groups = [...day[slot].reduce((map, item) => map.set(item.topicId, [...(map.get(item.topicId) || []), item]), new Map()).values()];
  const minutes = day[slot].reduce((sum, item) => sum + item.minutes, 0) + fixed.reduce((sum, task) => sum + task[2], 0);
  const Mark = slot === 'morning' ? Sunrise : Moon;
  const nextGroup = groups.find((group) => group.some((item) => !completed.has(item.id)));
  return <section className={`plan-block plan-block--${slot}${progress.percent === 100 ? ' is-done' : ''}`}>
    <header>
      <span className="plan-block-icon"><Mark size={20}/></span>
      <div><h2>{slot === 'morning' ? 'Morning · Learn' : 'Night · Practise'}</h2><p>{time} · 2 hours · about {minutes} min planned</p></div>
      <strong>{progress.done}/{progress.total}</strong>
    </header>
    <div className="plan-bar"><i style={{ width: `${progress.percent}%` }}/></div>
    <ul className="plan-tasks">
      {fixed.map(([key, text, taskMinutes, view]) => {
        const id = `${day.date}:${slot}:${key}`;
        return <li key={id} className={checks[id] ? 'is-ticked' : ''}>
          <label><input type="checkbox" checked={!!checks[id]} onChange={() => onCheck(id)}/><span>{text}</span></label>
          <small>{taskMinutes} min</small>
          {view && <button type="button" onClick={() => onOpenView(view)} aria-label={`Open tool for: ${text}`}><ArrowRight size={14}/></button>}
        </li>;
      })}
    </ul>
    {groups.map((items) => <details key={items[0].topicId} className="plan-topic" open={items === nextGroup}>
      <summary><span>{items[0].topic.replace(/^A2Z · /, 'DSA · ').replace(/^\d+(\.\d+)*[.)]?\s*/, '')}</span><small>{items.filter((item) => completed.has(item.id)).length}/{items.length}</small></summary>
      <ul className="plan-tasks">{items.map((item) => <li key={item.id} className={completed.has(item.id) ? 'is-ticked' : ''}>
        <label><input type="checkbox" checked={completed.has(item.id)} onChange={() => onToggle(item.id)}/><span>{item.text}</span></label>
        <small>{item.minutes} min</small>
      </li>)}</ul>
      <button type="button" className="plan-link" onClick={() => onOpenTopic(items[0].sectionId, items[0].topicId)}>Open study notes <ArrowRight size={13}/></button>
      {items[0].topicId.startsWith('a2z-') && <a className="plan-link plan-sheet" href={STRIVER_SHEET} target="_blank" rel="noreferrer">Striver A2Z sheet ↗</a>}
    </details>)}
    <button type="button" className="plan-timer" onClick={session ? onFinish : onStart}>
      <Timer size={15}/>{session ? <>Stop timer · <Elapsed since={session}/></> : 'Start study timer'}
    </button>
  </section>;
}

const shortDate = (key) => label(key, { day: 'numeric', month: 'short' });

function HolidayPanel({ settings, finish, onSettings }) {
  const today = dayKey();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const breaks = settings.breaks || [];
  const current = breaks.filter((range) => range.to >= today);
  const valid = from >= settings.startDate && to >= from && daysBetween(from, to) < 180;
  const add = () => {
    // Overlapping or touching holidays are merged so no date is listed twice.
    const merged = [...breaks, { from, to }].sort((a, b) => a.from.localeCompare(b.from)).reduce((list, range) => {
      const last = list.at(-1);
      if (last && range.from <= addDays(last.to, 1)) last.to = range.to > last.to ? range.to : last.to;
      else list.push({ ...range });
      return list;
    }, []);
    onSettings({ breaks: merged });
  };
  // Ending early keeps the days already taken and drops the rest.
  const end = (range) => onSettings({ breaks: breaks.flatMap((entry) => entry !== range ? [entry] : range.from < today ? [{ from: range.from, to: addDays(today, -1) }] : []) });
  return <details className="plan-panel">
    <summary><Palmtree size={14}/> Going on holiday? Pause the plan</summary>
    <p>No tasks are planned on holiday dates. Your work moves back by the same days, and your streak is kept. Finish date now: {shortDate(finish)}.</p>
    <div className="plan-settings">
      <label>First day off<input type="date" min={settings.startDate} value={from} onChange={(event) => { setFrom(event.target.value); if (event.target.value > to) setTo(event.target.value); }}/></label>
      <label>Last day off<input type="date" min={from} value={to} onChange={(event) => setTo(event.target.value)}/></label>
      <button type="button" className="plan-pause" disabled={!valid} onClick={add}><Pause size={14}/> Pause these days</button>
    </div>
    {current.map((range) => <div className="plan-break" key={range.from}>
      <span>{shortDate(range.from)} to {shortDate(range.to)}</span>
      <button type="button" className="plan-link" onClick={() => end(range)}>{range.from <= today ? 'I’m back, resume today' : 'Cancel'}</button>
    </div>)}
  </details>;
}

export function DailyPlanView({ catalog, completed, itemData, sessions, activeSession, clock, settings, onSettings, onToggle, onOpenTopic, onOpenView, onStartSession, onFinishSession }) {
  const plan = usePlan(catalog, settings);
  const today = dayKey();
  const clamp = (key) => key < settings.startDate ? settings.startDate : key > plan.days.at(-1).date ? plan.days.at(-1).date : key;
  const [selected, setSelected] = useState(() => clamp(today));
  useEffect(() => { setSelected((current) => clamp(current)); }, [settings.startDate, settings.endDate]);
  const checks = settings.checks || {};
  const index = Math.max(0, plan.days.findIndex((day) => day.date === selected));
  const day = plan.days[index];
  const weekStart = Math.floor(index / 7) * 7;
  const overdue = plan.days.filter((entry) => entry.date < today).flatMap((entry) => [...entry.morning, ...entry.night]).filter((item) => !completed.has(item.id));
  const morning = blockProgress(day, 'morning', completed, checks);
  const night = blockProgress(day, 'night', completed, checks);
  const percent = Math.round((morning.done + night.done) / Math.max(1, morning.total + night.total) * 100);
  const streak = studyStreak(sessions, itemData, completed, checks, settings.breaks);
  const planned = plan.days.flatMap((entry) => [...entry.morning, ...entry.night]);
  const overall = planned.length ? Math.round(planned.filter((item) => completed.has(item.id)).length / planned.length * 100) : 0;
  const onCheck = (id) => onSettings({ checks: { ...checks, [id]: !checks[id] } });
  const replan = () => { if (window.confirm('Spread all unfinished items evenly from today to your target date?')) { const daysOff = plan.days.filter((entry) => entry.date >= today && entry.type === 'off').length;
      onSettings({ startDate: today, endDate: addDays(plan.endDate, -daysOff), doneBefore: [...completed] }); setSelected(today); } };
  const download = () => {
    const url = URL.createObjectURL(new Blob([calendarFile({ ...settings, endDate: plan.endDate })], { type: 'text/calendar' }));
    const link = document.createElement('a'); link.href = url; link.download = 'backend-atlas-study-plan.ics'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const block = { day, completed, checks, onToggle, onCheck, onOpenTopic, onOpenView, session: activeSession, clock, onStart: onStartSession, onFinish: onFinishSession };

  const upNext = day.type === 'off' ? null : ['morning', 'night'].flatMap((slot) => [
    ...routines(day)[slot].filter(([key]) => !checks[`${day.date}:${slot}:${key}`]).map(([key, text, minutes]) => ({ id: `${day.date}:${slot}:${key}`, text, minutes, slot, routine: true })),
    ...day[slot].filter((item) => !completed.has(item.id)).map((item) => ({ ...item, slot })),
  ])[0];

  return <div className="page-content plan-page">
    <header className="plan-hero">
      <div>
        <span className="plan-eyebrow">{day.type === 'off' ? 'Plan paused' : `Day ${day.number} of ${plan.studyDays} · ${routines(day).title}`}</span>
        <h1>{selected === today ? 'Today' : label(selected)}</h1>
        <p>{day.type === 'off' ? 'Holiday. Nothing is planned, so enjoy the break.' : percent === 100 ? 'Both blocks done. Great work, rest well.' : percent >= 50 ? 'More than halfway. Finish strong.' : percent > 0 ? 'Good start. Keep going, one tick at a time.' : `${label(selected)} · start with the first box.`}</p>
      </div>
      <div className="plan-ring" style={{ '--p': `${percent * 3.6}deg` }} role="img" aria-label={`${percent}% of this day done`}><span>{percent}%</span></div>
    </header>

    <div className="plan-stats">
      <div><strong>{Math.max(0, daysBetween(today, plan.endDate))}</strong><span>days to {shortDate(plan.endDate)}</span></div>
      <div><strong><Flame size={18}/>{streak}</strong><span>day streak</span></div>
      <div><strong>{overall}%</strong><span>of plan complete</span></div>
      <div className={overdue.length ? 'is-warning' : ''}><strong>{overdue.length}</strong><span>to catch up</span></div>
    </div>

    {upNext && <section className="plan-next">
      <div><small>Up next · {upNext.slot === 'morning' ? 'Morning' : 'Night'} · {upNext.minutes} min</small><strong>{upNext.text}</strong>{upNext.topic && <span>{upNext.topic.replace(/^A2Z · /, 'DSA · ')}</span>}</div>
      <button type="button" onClick={() => upNext.routine ? onCheck(upNext.id) : onToggle(upNext.id)}><Check size={16}/> Done</button>
    </section>}

    <div className="plan-tools">
    <HolidayPanel settings={settings} finish={plan.endDate} onSettings={onSettings}/>
    <details className="plan-panel">
      <summary>Timetable settings</summary>
      <div className="plan-settings">
        <label>Morning starts<input type="time" value={settings.morningTime} onChange={(event) => event.target.value && onSettings({ morningTime: event.target.value })}/></label>
        <label>Night starts<input type="time" value={settings.nightTime} onChange={(event) => event.target.value && onSettings({ nightTime: event.target.value })}/></label>
        <label>Target (before holidays)<input type="date" min={addDays(settings.startDate, 30)} value={settings.endDate} onChange={(event) => event.target.value >= addDays(settings.startDate, 30) && onSettings({ endDate: event.target.value })}/></label>
      </div>
      <p>Each learning day needs about {plan.morningLoad} min in the morning and {plan.nightLoad} min at night, out of {BLOCK_MINUTES}. {Math.max(plan.morningLoad, plan.nightLoad) > 110 ? 'That is a tight pace, so Sundays are your buffer.' : 'You have some breathing room.'} Sundays are for revision and the last two weeks are mock interviews.</p>
      <div className="plan-actions">
        <button type="button" className="plan-link" onClick={download}><CalendarPlus size={14}/> Add both blocks to my calendar (.ics)</button>
        <button type="button" className="plan-link" onClick={replan}><RotateCcw size={13}/> Re-plan from today</button>
      </div>
    </details>
    </div>

    <nav className="plan-week" aria-label="Choose a day">
      <button type="button" onClick={() => setSelected(clamp(addDays(selected, -7)))} aria-label="Previous week"><ChevronLeft size={16}/></button>
      {plan.days.slice(weekStart, weekStart + 7).map((entry) => {
        const a = blockProgress(entry, 'morning', completed, checks), b = blockProgress(entry, 'night', completed, checks);
        const full = a.percent === 100 && b.percent === 100;
        return <button type="button" key={entry.date} className={`plan-day${entry.date === selected ? ' is-selected' : ''}${entry.date === today ? ' is-today' : ''}${full ? ' is-full' : ''}`} aria-pressed={entry.date === selected} onClick={() => setSelected(entry.date)}>
          <small>{label(entry.date, { weekday: 'short' })}</small><b>{toDate(entry.date).getDate()}</b>
          <span>{entry.type === 'off' ? <Palmtree size={12}/> : full ? <Check size={12}/> : a.done + b.done ? '•' : ''}</span>
        </button>;
      })}
      <button type="button" onClick={() => setSelected(clamp(addDays(selected, 7)))} aria-label="Next week"><ChevronRight size={16}/></button>
    </nav>

    {day.type !== 'off' && <div className="plan-blocks">
      <Block {...block} slot="morning" time={settings.morningTime}/>
      <Block {...block} slot="night" time={settings.nightTime}/>
    </div>}


    {overdue.length > 0 && <details className="plan-panel">
      <summary>Catch up · {overdue.length} items from earlier days</summary>
      <ul className="plan-tasks">{overdue.slice(0, 15).map((item) => <li key={item.id}><label><input type="checkbox" checked={false} onChange={() => onToggle(item.id)}/><span>{item.text}</span></label><small>{item.minutes} min</small></li>)}</ul>
      {overdue.length > 15 && <p>Showing the oldest 15. Fell far behind? Re-plan to spread the rest over the remaining days.</p>}
      <button type="button" className="plan-link" onClick={replan}><RotateCcw size={13}/> Re-plan from today</button>
    </details>}
  </div>;
}

export function DailyPlanBanner({ catalog, settings, completed, onOpen }) {
  const plan = usePlan(catalog, settings);
  const day = plan.days.find((entry) => entry.date === dayKey());
  if (!day) return null;
  if (day.type === 'off') return <button type="button" className="plan-banner" onClick={onOpen}><span><small>Plan paused</small><strong>You are on holiday</strong></span><Palmtree size={17}/></button>;
  const a = blockProgress(day, 'morning', completed, settings.checks || {}), b = blockProgress(day, 'night', completed, settings.checks || {});
  return <button type="button" className="plan-banner" onClick={onOpen}>
    <span><small>Day {day.number} of {plan.studyDays}</small><strong>Open today’s timetable</strong></span>
    <span><Sunrise size={15}/> {a.done}/{a.total}</span><span><Moon size={15}/> {b.done}/{b.total}</span>
    <ArrowRight size={17}/>
  </button>;
}
