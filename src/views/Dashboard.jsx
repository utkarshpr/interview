import { Elapsed } from '../Elapsed.jsx';
import { useEffect, useState } from 'react';
import { fmt, Icon, ProgressBar, CountUp, getStats } from './shared.jsx';

// Lets you type freely (including clearing the box) and applies the 15-600 limit on blur or Enter.
export function MinutesInput({ value, onCommit, min = 15, max = 600 }) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setDraft(String(value)); }, [value, editing]);
  function commit() {
    setEditing(false);
    const parsed = Number(draft);
    const next = Math.max(min, Math.min(max, Number.isFinite(parsed) && draft.trim() ? Math.round(parsed) : value));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  }
  return <input type="number" inputMode="numeric" min={min} max={max} step="5" value={draft} aria-label="Daily study goal in minutes" onFocus={() => setEditing(true)} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>;
}

export function TodayCard({ stats, nextItem, reviewItems, weakItems, onContinue, onReviewItem }) {
  if (!stats.done && !reviewItems.length && !weakItems.length) {
    return <section className="today-card today-card--start">
      <div><div className="eyebrow eyebrow--muted">START HERE</div><h2>Begin with {nextItem?.section.title || 'the first section'}</h2><p>{nextItem ? `First up: ${nextItem.topic.title}. Tick items as you learn them and this page will plan your days.` : 'Pick a section from the sidebar.'}</p></div>
      <button className="primary-button" onClick={onContinue} disabled={!nextItem}>Start learning <Icon name="arrow" size={17}/></button>
    </section>;
  }
  const picks = [...reviewItems.slice(0, 3).map((item) => ({ item, tag:'Review due' })), ...weakItems.filter((item) => !reviewItems.some((due) => due.id === item.id)).slice(0, 3).map((item) => ({ item, tag:'Weak spot' }))].slice(0, 5);
  return <section className="today-card">
    <div className="study-tool-heading"><div><div className="eyebrow eyebrow--muted">TODAY'S PLAN</div><h2>Pick up where you left off</h2></div></div>
    <div className="today-list">
      {picks.map(({ item, tag }) => <button key={item.id} onClick={() => onReviewItem(item)}><span className="today-tag">{tag}</span><span><strong>{item.text}</strong><small>{item.topic.title} · {item.section.title}</small></span></button>)}
      {nextItem && <button onClick={onContinue}><span className="today-tag today-tag--new">New</span><span><strong>{nextItem.text}</strong><small>{nextItem.topic.title} · {nextItem.section.title}</small></span></button>}
    </div>
  </section>;
}

export function Dashboard({ planBanner, catalog, profile, stats, completedSections, activeTopics, nextItem, onOpen, onContinue, completed, reviewItems, sessions, activeSession, clock, todayMinutes, totalMinutes, studyStreak, preferences, reminderMessage, onUpdatePreferences, onSetReminder, onStartSession, onFinishSession, onReviewItem, onOpenFlashcards, weakItems }) {
  const recentSessions = [...sessions].slice(-5).reverse();
  return <div className="page-content dashboard-page">
    <section className="welcome-row">
      <div>
        <div className="eyebrow"><span className="eyebrow-mark"/> YOUR LEARNING WORKSPACE</div>
        <h1>Build depth, one concept at a time.</h1>
        <p className="welcome-subtitle">A focused path through the systems and engineering skills behind senior backend work.</p>
      </div>
      <button className="primary-button continue-button" onClick={onContinue} disabled={!nextItem}>
        <span>{stats.done ? 'Continue learning' : 'Start learning'}</span><Icon name="arrow" size={17}/>
      </button>
    </section>

    {planBanner}

    <TodayCard stats={stats} nextItem={nextItem} reviewItems={reviewItems} weakItems={weakItems} onContinue={onContinue} onReviewItem={onReviewItem}/>

    <section className="summary-grid" aria-label="Learning progress summary">
      <article className="summary-card summary-card--lead">
        <div className="summary-card-top"><span className="summary-label">Overall progress</span><span className="summary-icon"><Icon name="spark" size={17}/></span></div>
        <div className="overall-row"><div className="overall-number"><CountUp value={stats.percent}/><span>%</span></div><div className="progress-ring" role="img" aria-label={`${stats.percent}% complete`} style={{ '--p': `${stats.percent * 3.6}deg` }}><i/></div></div>
        <div className="summary-foot"><span>{fmt.format(stats.done)} topics completed</span><span>{fmt.format(stats.total)} total</span></div>
      </article>
      <article className="summary-card">
        <div className="summary-card-top"><span className="summary-label">Sections completed</span><span className="summary-icon"><Icon name="check" size={17}/></span></div>
        <div className="summary-number"><CountUp value={completedSections}/><span> / {catalog.sections.length}</span></div>
        <p className="summary-caption">Full curriculum areas</p>
      </article>
      <article className="summary-card">
        <div className="summary-card-top"><span className="summary-label">In progress</span><span className="summary-icon"><Icon name="book" size={17}/></span></div>
        <div className="summary-number"><CountUp value={activeTopics}/><span> topics</span></div>
        <p className="summary-caption">Started, with more to explore</p>
      </article>
    </section>

    <section className="curriculum-heading">
      <div><div className="eyebrow eyebrow--muted">THE CURRICULUM</div><h2>Your backend engineering map</h2><p>Explore a section, mark topics as you learn, and pick up where you left off.</p></div>
      <span className="curriculum-total"><Icon name="check" size={15}/>{fmt.format(stats.done)} / {fmt.format(stats.total)} done</span>
    </section>

    <section className="curriculum-grid">
      {catalog.sections.map((section, index) => {
        const sectionStats = getStats(section, completed);
        const firstTopic = section.topics.find((topic) => topic.items.some((item) => !completed.has(item.id))) || section.topics[0];
        return <button key={section.id} className={`curriculum-card curriculum-card--${index + 1}`} onClick={() => onOpen(section.id)}>
          <div className="curriculum-card-top"><span className={`section-number section-number--${index + 1}`}>{String(index + 1).padStart(2, '0')}</span><span className="card-open"><Icon name="arrow" size={16}/></span></div>
          <h3>{section.title}</h3>
          <p>{section.topicCount} learning units <span>·</span> {fmt.format(sectionStats.total)} tracked items</p>
          <div className="card-progress-label"><span>Progress</span><strong>{sectionStats.percent}%</strong></div>
          <ProgressBar value={sectionStats.percent} muted/>
          <div className="card-bottom"><span>{fmt.format(sectionStats.done)} of {fmt.format(sectionStats.total)} complete</span>{firstTopic && <span className="card-next">{sectionStats.percent === 100 ? 'Review section' : 'Open section'} <Icon name="arrow" size={14}/></span>}</div>
        </button>;
      })}
    </section>
    <section className="today-heading"><div className="eyebrow eyebrow--muted">TODAY</div><h2>Study tools</h2></section>
    <section className="study-tools-grid" aria-label="Study tools">
      <article className="study-tool-card study-session-card">
        <div className="study-tool-heading"><div><div className="eyebrow eyebrow--muted">FOCUS TIME</div><h2>Study session</h2></div><span className="study-today">Today · {todayMinutes} min</span></div>
        <div className="study-clock"><Elapsed since={activeSession} hours/></div>
        <p>{activeSession ? 'Session in progress. Your time is saved locally.' : `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m studied in total`}</p>
        <button className={`primary-button session-button ${activeSession ? 'session-button--stop' : ''}`} onClick={activeSession ? onFinishSession : onStartSession}>{activeSession ? 'Finish session' : 'Start study session'}</button>
        {recentSessions.length > 0 && <div className="recent-sessions"><strong>Recent sessions</strong>{recentSessions.slice(0, 3).map((session, index) => <span key={`${session.endedAt}-${index}`}>{session.date} <b>{session.minutes} min</b></span>)}</div>}
      </article>
      <article className="study-tool-card review-card">
        <div className="study-tool-heading"><div><div className="eyebrow eyebrow--muted">SPACED REVIEW</div><h2>Review reminders</h2></div><span className="review-count">{reviewItems.length} due</span></div>
        <p className="review-intro">Mark uncertain topics, then use spaced repetition to strengthen recall.</p><button className="flashcard-dashboard-link" onClick={onOpenFlashcards}>Open flashcard review →</button>
        {reviewItems.length ? <div className="review-list">{reviewItems.slice(0, 4).map((item) => <button key={item.id} onClick={() => onReviewItem(item)}><span><strong>{item.text}</strong><small>{item.topic.title} · {item.section.title}</small></span><Icon name="arrow" size={15}/></button>)}</div> : <div className="review-empty"><span className="review-check"><Icon name="check" size={14}/></span><span>No reviews due. Mark an item “Need review” while studying.</span></div>}
      </article>
      <article className="study-tool-card routine-card">
        <div className="study-tool-heading"><div><div className="eyebrow eyebrow--muted">STUDY ROUTINE</div><h2>Daily target</h2></div><span className="study-today">🔥 {studyStreak} day streak</span></div>
        <div className="goal-summary"><strong>{todayMinutes}<small> / {preferences.dailyGoalMinutes || 90} min</small></strong><span>{todayMinutes >= (preferences.dailyGoalMinutes || 90) ? 'Daily target reached' : `${Math.max(0,(preferences.dailyGoalMinutes || 90)-todayMinutes)} minutes to go`}</span></div>
        <ProgressBar value={Math.min(100,Math.round(todayMinutes/(preferences.dailyGoalMinutes || 90)*100))} muted/>
        <details className="goal-details"><summary>Goal & reminder settings</summary><div className="goal-settings"><label>Daily minutes<MinutesInput value={preferences.dailyGoalMinutes || 90} onCommit={(minutes) => onUpdatePreferences({dailyGoalMinutes:minutes})}/></label><label>Reminder time<input type="time" value={preferences.reminderTime || '19:00'} onChange={(event) => onUpdatePreferences({reminderTime:event.target.value})}/></label></div>
        <button className="reminder-button" onClick={() => onSetReminder(!preferences.reminderEnabled)}>{preferences.reminderEnabled ? 'Turn daily reminder off' : 'Enable daily reminder'}</button>
        <p className="reminder-footnote">Reminder notifications appear while this app is open. {reminderMessage}</p></details>
      </article>
    </section>
    
    <footer className="dashboard-footer"><span>Welcome, {profile?.name || 'learner'}.</span><span>Your progress stays on this device.</span></footer>
  </div>;
}
