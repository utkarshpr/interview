import { fmt, Icon, ProgressBar, CountUp, getStats } from './shared.jsx';

export function Dashboard({ catalog, stats, completedSections, activeTopics, nextItem, onOpen, onContinue, completed }) {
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
  </div>;
}
