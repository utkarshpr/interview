import { useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Flame, Moon, Palmtree, Plus, Sunrise, Timer, Trash2 } from 'lucide-react';
import { blockProgress, studyStreak, usePlan } from './DailyPlan.jsx';
import { BLOCK_MINUTES, addDays, dayKey, daysBetween, routines, toDate } from './data/studyPlan.js';
import { Elapsed } from './Elapsed.jsx';
import './home.css';

const format = (key, options) => toDate(key).toLocaleDateString('en-GB', options);
const short = (key) => format(key, { day: 'numeric', month: 'short' });
const toMinutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const clockLabel = (minutes) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const SLOTS = [['morning', 'Morning · Learn', Sunrise], ['night', 'Night · Practise', Moon]];

function TodoRow({ todo, today, onToggle, onRemove }) {
  const late = !todo.done && todo.date < today;
  return <li className={todo.done ? 'is-ticked' : ''}>
    <label><input type="checkbox" checked={todo.done} onChange={() => onToggle(todo.id)}/><span>{todo.text}</span></label>
    {todo.date !== today && <small className={late ? 'is-late' : ''}>{late ? `From ${short(todo.date)}` : short(todo.date)}</small>}
    <button type="button" onClick={() => onRemove(todo.id)} aria-label={`Delete ${todo.text}`}><Trash2 size={14}/></button>
  </li>;
}

export function HomeView({ name, catalog, completed, itemData, sessions, activeSession, clock, settings, todos, events, reviewCount, onToggle, onSettings, onTodos, onEvents, onOpenView, onStartSession, onFinishSession }) {
  const plan = usePlan(catalog, settings);
  const today = dayKey(new Date(clock));
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [draft, setDraft] = useState('');
  const [entry, setEntry] = useState({ text: '', type: 'To-do', time: '' });
  const checks = settings.checks || {};
  const byDate = new Map(plan.days.map((day) => [day.date, day]));

  const percentOf = (day) => {
    if (!day || day.type === 'off') return 0;
    const a = blockProgress(day, 'morning', completed, checks), b = blockProgress(day, 'night', completed, checks);
    return Math.round((a.done + b.done) / Math.max(1, a.total + b.total) * 100);
  };
  const todayPlan = byDate.get(today);
  const holiday = todayPlan?.type === 'off';
  const percent = percentOf(todayPlan);
  const streak = studyStreak(sessions, itemData, completed, checks, settings.breaks);

  const addTodo = (text, date) => onTodos([...todos, { id: `todo-${Date.now()}`, text, date, done: false }]);
  const toggleTodo = (id) => onTodos(todos.map((todo) => todo.id === id ? { ...todo, done: !todo.done, doneOn: todo.done ? null : today } : todo));
  const removeTodo = (id) => onTodos(todos.filter((todo) => todo.id !== id));
  // Unfinished to-dos carry over; finished ones stay visible for the day they were ticked.
  const myList = todos.filter((todo) => todo.done ? todo.doneOn === today : todo.date <= today).sort((a, b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date));
  const later = todos.filter((todo) => !todo.done && todo.date > today).sort((a, b) => a.date.localeCompare(b.date));

  // What to do now, judged against the two study windows.
  const now = new Date(clock);
  const minuteNow = now.getHours() * 60 + now.getMinutes();
  const windows = SLOTS.map(([slot, title]) => ({ slot, title, start: toMinutes(settings[`${slot}Time`]) })).sort((a, b) => a.start - b.start);
  const unfinished = (slot) => todayPlan && blockProgress(todayPlan, slot, completed, checks).percent < 100;
  const current = windows.find((window) => minuteNow >= window.start && minuteNow < window.start + BLOCK_MINUTES && unfinished(window.slot));
  const upcoming = windows.find((window) => window.start > minuteNow && unfinished(window.slot));
  const missed = windows.find((window) => window.start <= minuteNow && unfinished(window.slot));
  const focus = current || upcoming || missed;
  const nowTitle = holiday ? 'You are on holiday' : !todayPlan ? 'Your plan has not started for today' : !focus ? 'All done for today' : current ? `Now: ${focus.title}` : upcoming ? `Next at ${clockLabel(focus.start)}: ${focus.title}` : `Still open: ${focus.title}`;

  // The next few unticked tasks of the block in focus, so they can be ticked from Home.
  const queue = !focus || holiday ? [] : [
    ...routines(todayPlan)[focus.slot].filter(([key]) => !checks[`${today}:${focus.slot}:${key}`]).map(([key, text, minutes]) => ({ id: `${today}:${focus.slot}:${key}`, text, minutes, routine: true })),
    ...todayPlan[focus.slot].filter((item) => !completed.has(item.id)),
  ];
  const tick = (task) => task.routine ? onSettings({ checks: { ...checks, [task.id]: true } }) : onToggle(task.id);

  const eventsOn = (date) => events.filter((event) => event.date === date);
  const timeline = [
    ...(todayPlan && !holiday ? SLOTS.map(([slot, title, Mark]) => ({ key: slot, time: settings[`${slot}Time`], title, Mark, progress: blockProgress(todayPlan, slot, completed, checks), view: 'daily' })) : []),
    ...eventsOn(today).map((event) => ({ key: event.id, time: event.time || '', title: event.title, detail: event.type, view: 'calendar' })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const [year, monthNumber] = month.split('-').map(Number);
  const first = dayKey(new Date(year, monthNumber - 1, 1));
  const gridStart = addDays(first, -((toDate(first).getDay() + 6) % 7));
  const grid = Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
  const moveMonth = (step) => setMonth(dayKey(new Date(year, monthNumber - 1 + step, 1)).slice(0, 7));
  const weekStart = addDays(today, -((toDate(today).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));

  const selectedPlan = byDate.get(selected);
  const overdue = plan.days.filter((day) => day.date < today).reduce((sum, day) => sum + [...day.morning, ...day.night].filter((item) => !completed.has(item.id)).length, 0);
  const interview = events.filter((event) => event.type === 'Interview' && event.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const addEntry = (event) => {
    event.preventDefault();
    const text = entry.text.trim();
    if (!text) return;
    if (entry.type === 'To-do') addTodo(text, selected);
    else onEvents([...events, { id: `event-${Date.now()}`, title: text, type: entry.type, date: selected, time: entry.time, company: '', status: 'Planned', notes: '' }]);
    setEntry({ ...entry, text: '' });
  };
  const hour = now.getHours();

  return <div className="page-content home-page">
    <header className="home-hero">
      <div>
        <span>{!todayPlan || todayPlan.type === 'off' ? 'Holiday' : `Day ${todayPlan.number} of ${plan.studyDays}`}</span>
        <h1>{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}{name ? `, ${name}` : ''}</h1>
      </div>
      <dl>
        <div><dt>days left</dt><dd>{Math.max(0, daysBetween(today, plan.endDate))}</dd></div>
        <div><dt>day streak</dt><dd><Flame size={17}/>{streak}</dd></div>
        <div><dt>done today</dt><dd>{percent}%</dd></div>
      </dl>
    </header>

    <section className="home-card home-now">
      <div>
        <h2>{nowTitle}</h2>
        <p>{queue.length ? `${queue.length} ${queue.length === 1 ? 'task' : 'tasks'} left in this block` : holiday ? 'Nothing is planned. Enjoy the break.' : 'Add a to-do or look ahead on the calendar.'}</p>
      </div>
      {!holiday && <button type="button" className="home-primary" onClick={activeSession ? onFinishSession : onStartSession}><Timer size={16}/>{activeSession ? <>Stop · <Elapsed since={activeSession}/></> : 'Start timer'}</button>}
      <button type="button" className="home-ghost" onClick={() => onOpenView('daily')}>Open timetable <ArrowRight size={14}/></button>
      {queue.length > 0 && <ul className="home-todos home-queue">{queue.slice(0, 4).map((task) => <li key={task.id}>
        <label><input type="checkbox" checked={false} onChange={() => tick(task)}/><span>{task.text}</span></label>
        <small>{task.minutes} min</small>
      </li>)}</ul>}
    </section>

    <div className="home-columns">
      <div className="home-column">
        <section className="home-card">
          <h2>How my day looks</h2>
          {timeline.length ? <ol className="home-timeline">{timeline.map(({ key, time, title, detail, Mark, progress, view }) => <li key={key}>
            <time>{time || 'All day'}</time>
            <button type="button" onClick={() => onOpenView(view)}>
              <span>{Mark && <Mark size={15}/>}<strong>{title}</strong></span>
              <small>{progress ? `${progress.done} of ${progress.total} done` : detail}</small>
              {progress && <i><b style={{ width: `${progress.percent}%` }}/></i>}
            </button>
          </li>)}</ol> : <p>{holiday ? 'Holiday: no study blocks today.' : 'Nothing scheduled today.'}</p>}
        </section>

        <section className="home-card">
          <h2>My to-do</h2>
          <form className="home-add" onSubmit={(event) => { event.preventDefault(); if (draft.trim()) { addTodo(draft.trim(), today); setDraft(''); } }}>
            <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add a task for today" aria-label="New task for today"/>
            <button type="submit" className="home-primary" aria-label="Add task"><Plus size={16}/></button>
          </form>
          {myList.length ? <ul className="home-todos">{myList.map((todo) => <TodoRow key={todo.id} todo={todo} today={today} onToggle={toggleTodo} onRemove={removeTodo}/>)}</ul> : <p>No tasks yet for today.</p>}
          {later.length > 0 && <details><summary>Coming up ({later.length})</summary><ul className="home-todos">{later.map((todo) => <TodoRow key={todo.id} todo={todo} today={today} onToggle={toggleTodo} onRemove={removeTodo}/>)}</ul></details>}
        </section>

        <section className="home-card">
          <h2>This week</h2>
          <div className="home-week">{week.map((date) => {
            const day = byDate.get(date), done = percentOf(day);
            return <div key={date} className={date === today ? 'is-today' : ''} title={day?.type === 'off' ? 'Holiday' : `${done}% done`}>
              <i><b style={{ height: `${done}%` }}/></i><small>{format(date, { weekday: 'short' })}</small>
              <small>{day?.type === 'off' ? 'Off' : !day || date > today ? '–' : done === 100 ? 'Done' : date < today && !done ? 'Missed' : `${done}%`}</small>
            </div>;
          })}</div>
        </section>

        <section className="home-card">
          <h2>Don’t forget</h2>
          <ul className="home-reminders">
            <li><button type="button" onClick={() => onOpenView('flashcards')}><span>Reviews due</span><strong>{reviewCount}</strong></button></li>
            <li><button type="button" onClick={() => onOpenView('daily')}><span>Items to catch up</span><strong>{overdue}</strong></button></li>
            <li><button type="button" onClick={() => onOpenView('calendar')}><span>Next interview</span><strong>{interview ? `${short(interview.date)} · ${interview.company || interview.title}` : 'None added'}</strong></button></li>
          </ul>
        </section>
      </div>

      <div className="home-column">
        <section className="home-card">
          <div className="home-month">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month"><ChevronLeft size={16}/></button>
            <h2>{format(first, { month: 'long', year: 'numeric' })}</h2>
            <button type="button" onClick={() => moveMonth(1)} aria-label="Next month"><ChevronRight size={16}/></button>
            <button type="button" onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>Today</button>
          </div>
          <div className="home-grid">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, index) => <em key={index}>{letter}</em>)}
            {grid.map((date) => {
              const day = byDate.get(date), done = percentOf(day);
              const marks = [eventsOn(date).length && 'event', todos.some((todo) => todo.date === date && !todo.done) && 'todo'].filter(Boolean);
              return <button type="button" key={date} aria-pressed={date === selected} aria-label={format(date, { day: 'numeric', month: 'long' })} onClick={() => setSelected(date)}
                className={[date.slice(0, 7) !== month && 'is-outside', date === today && 'is-today', date === selected && 'is-selected', day?.type === 'off' && 'is-off', done === 100 ? 'is-full' : done > 0 && 'is-part'].filter(Boolean).join(' ')}>
                {Number(date.slice(8))}<span>{marks.map((mark) => <i key={mark} className={`mark-${mark}`}/>)}</span>
              </button>;
            })}
          </div>
          <p className="home-legend"><span className="is-full">Done</span><span className="is-part">Started</span><span className="is-off">Holiday</span><span><i className="mark-event"/>Event</span><span><i className="mark-todo"/>To-do</span></p>

          <div className="home-selected">
            <h3>{format(selected, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <p>{!selectedPlan ? 'Outside your study plan.' : selectedPlan.type === 'off' ? <><Palmtree size={13}/> Holiday</> : `Day ${selectedPlan.number} · ${routines(selectedPlan).title} · ${percentOf(selectedPlan)}% done`}</p>
            {eventsOn(selected).map((event) => <div className="home-event" key={event.id}><i className="mark-event"/><span>{event.time && `${event.time} · `}{event.title}</span><small>{event.type}</small></div>)}
            <ul className="home-todos">{todos.filter((todo) => todo.date === selected).map((todo) => <TodoRow key={todo.id} todo={todo} today={today} onToggle={toggleTodo} onRemove={removeTodo}/>)}</ul>
            <form className="home-add" onSubmit={addEntry}>
              <select value={entry.type} onChange={(event) => setEntry({ ...entry, type: event.target.value })} aria-label="What to add"><option>To-do</option><option>Interview</option><option>Event</option></select>
              <input value={entry.text} onChange={(event) => setEntry({ ...entry, text: event.target.value })} placeholder="Add to this date" aria-label="Title"/>
              {entry.type !== 'To-do' && <input type="time" value={entry.time} onChange={(event) => setEntry({ ...entry, time: event.target.value })} aria-label="Time"/>}
              <button type="submit" className="home-primary" aria-label="Add to this date"><Plus size={16}/></button>
            </form>
          </div>
        </section>
      </div>
    </div>
  </div>;
}
