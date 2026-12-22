import '../study.css';
import { useState } from 'react';
import { resolvePrerequisites } from '../data/prerequisites.js';
import { resolveTopicContent } from '../data/topicContent.js';
import { ItemNote } from '../NoteModal.jsx';
import { Icon, ProgressBar, getStats, cleanHeading } from './shared.jsx';

export function estimateItem(item) {
  const text = item.text || '';
  if (item.kind === 'Exercise') return { level: 'Hands-on', minutes: 20 };
  if (item.kind === 'Concept') return { level: 'Easy', minutes: 3 };
  if (text.length > 90 || /design|architect|trade-?off|scal|consisten|concurren|distributed|internals|optimi|failure|deadlock/i.test(text)) return { level: 'Hard', minutes: 8 };
  if (/differen|compare|\bvs\b|why|how|when/i.test(text)) return { level: 'Medium', minutes: 5 };
  return { level: 'Easy', minutes: 3 };
}

export function agoLabel(timestamp) {
  if (!timestamp) return '';
  const days = Math.floor((Date.now() - timestamp) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days}d ago`;
}

export function itemStatus(isDone, details) {
  if (isDone) return details.confidence === 'confident' ? 'Confident' : 'Done';
  if (details.confidence || details.note || details.touchedAt) return details.confidence === 'practicing' ? 'Practicing' : 'Learning';
  return 'Not started';
}

export function answerOutline(item) {
  const text = item.text || '';
  if (item.kind === 'Exercise') return 'Approach, key steps, edge cases, complexity…';
  if (/differen|compare|\bvs\b/i.test(text)) return 'List 3 differences, then when you would pick each…';
  if (/design|architect|scal/i.test(text)) return 'Requirements, core components, trade-offs, failure modes…';
  if (/^what is|^what are|^define/i.test(text)) return 'One-line definition, why it exists, a short example…';
  return 'Your answer outline: definition, example, trade-offs…';
}

export function SectionView({ section, catalog, completed, onToggle, itemData, onUpdateItem, onOpenPrerequisite, expandedTopicId, setExpandedTopicId, search, setSearch, filter, setFilter, searchRef, onBack }) {
  // Explicit open/closed choice per item; items with saved study data start open.
  const [toolsOpen, setToolsOpen] = useState({});
  const stats = getStats(section, completed);
  const query = search.trim().toLowerCase();
  const filteredTopics = section.topics.map((topic) => {
    const matches = topic.items.filter((item) => {
      const matchesSearch = !query || item.text.toLowerCase().includes(query) || topic.title.toLowerCase().includes(query);
      const isDone = completed.has(item.id);
      const matchesFilter = filter === 'all' || (filter === 'done' && isDone) || (filter === 'todo' && !isDone);
      return matchesSearch && matchesFilter;
    });
    const titleMatches = !query || topic.title.toLowerCase().includes(query);
    const filterOnly = topic.items.filter((item) => filter === 'all' || (filter === 'done' && completed.has(item.id)) || (filter === 'todo' && !completed.has(item.id)));
    return { ...topic, visibleItems: titleMatches ? filterOnly : matches };
  }).filter((topic) => (topic.visibleItems.length > 0 || (!query && filter === 'all' && topic.items.length === 0)) && (!query || topic.title.toLowerCase().includes(query) || topic.visibleItems.length));

  const next = section.topics.flatMap((topic) => topic.items.map((item) => ({ topic, item }))).find(({ item }) => !completed.has(item.id));
  return <div className="page-content section-page">
    <div className="section-intro">
      <div className="section-intro-main">
        <button className="back-link" onClick={onBack}><span>CURRICULUM</span><b>/</b><strong>{section.title}</strong></button>
        <div className="eyebrow"><span className="eyebrow-mark"/> SECTION TRACKER</div>
        <h1>{section.title}</h1>
        <p>Work through each study area, question, and practical exercise. Your progress saves automatically.</p>
      </div>
      <div className="section-progress-card">
        <span className="summary-label">Section progress</span>
        <strong>{stats.percent}<small>%</small></strong>
        <ProgressBar value={stats.percent}/>
        <div className="summary-foot"><span>{stats.done} complete</span><span>{stats.total - stats.done} remaining</span></div>
      </div>
    </div>

    <div className="section-toolbar">
      <label className="search-field"><Icon name="search" size={18}/><input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a topic or question"/><kbd>⌘ K</kbd></label>
      <div className="filter-tabs" role="group" aria-label="Filter learning items">
        {[['all','All'],['todo','To do'],['done','Done']].map(([value,label]) => <button key={value} className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      <span className="result-count">{filteredTopics.length} learning units</span>
    </div>

    <div className="unit-list">
      {filteredTopics.map((topic, index) => {
        const prerequisites = resolvePrerequisites(catalog, section.id, topic.id);
        const learningNote = resolveTopicContent(catalog,section.id,topic.id);
        const prerequisiteProgress = prerequisites.map(({ section:prerequisiteSection, topic:prerequisiteTopic }) => {
          const done = prerequisiteTopic.items.filter((item) => completed.has(item.id)).length;
          return { section:prerequisiteSection, topic:prerequisiteTopic, done, total:prerequisiteTopic.items.length, complete:prerequisiteTopic.items.length > 0 && done === prerequisiteTopic.items.length };
        });
        const doneCount = topic.items.filter((item) => completed.has(item.id)).length;
        const isOpen = expandedTopicId === topic.id || (!!query && topic.visibleItems.length > 0);
        const percent = topic.items.length ? Math.round((doneCount / topic.items.length) * 100) : 0;
        return <article className={`unit-card ${isOpen ? 'unit-card--open' : ''}`} id={`topic-${topic.id}`} key={topic.id}>
          <button className="unit-header" onClick={() => setExpandedTopicId(isOpen && !query ? null : topic.id)} aria-expanded={isOpen}>
            <span className={`unit-index ${percent === 100 ? 'unit-index--done' : ''}`}>{percent === 100 ? <Icon name="check" size={15}/> : String(index + 1).padStart(2, '0')}</span>
            <span className="unit-copy"><strong>{cleanHeading(topic.title)}</strong>{topic.description && <small>{topic.description}</small>}</span>
            <span className="unit-count">{doneCount}/{topic.items.length}</span>
            <span className="unit-chevron"><Icon name="chevron" size={17}/></span>
          </button>
          {isOpen && <div className="unit-content">
            {learningNote && <aside className="topic-learning-card"><div className="topic-learning-label">QUICK STUDY NOTE</div><h3>{learningNote.title}</h3><p>{learningNote.explanation}</p><div className="topic-example"><strong>Example</strong><span>{learningNote.example}</span></div>{learningNote.resources.length > 0 && <div className="topic-resources"><strong>Official references</strong>{learningNote.resources.map(([label,url])=><a key={url} href={url} target="_blank" rel="noreferrer">{label} ↗</a>)}</div>}</aside>}
            {prerequisiteProgress.length > 0 && <section className="prerequisite-panel"><div className="prerequisite-panel-title"><strong>Recommended first</strong><span>{prerequisiteProgress.every((entry) => entry.complete) ? 'Prerequisites complete' : `${prerequisiteProgress.filter((entry) => entry.complete).length} of ${prerequisiteProgress.length} complete`}</span></div><div className="prerequisite-links">{prerequisiteProgress.map((entry) => <button key={`${entry.section.id}-${entry.topic.id}`} onClick={() => onOpenPrerequisite(entry.section.id,entry.topic.id)}><span className={`prerequisite-status ${entry.complete ? 'prerequisite-status--done' : ''}`}>{entry.complete ? <Icon name="check" size={11}/> : ''}</span><span><strong>{cleanHeading(entry.topic.title)}</strong><small>{entry.section.title}</small></span><b>{entry.done}/{entry.total}</b><Icon name="arrow" size={13}/></button>)}</div></section>}
            {topic.description && <p className="unit-description">{topic.description}</p>}
            {topic.items.length > 0 ? topic.visibleItems.map((item) => {
              const details = itemData[item.id] || {};
              const isDue = details.reviewAt && details.reviewAt <= Date.now();
              const hasData = !!(details.confidence || details.reviewAt || details.note);
              const showTools = !!toolsOpen[item.id];
              return <div className={`learning-item-wrap ${completed.has(item.id) ? 'learning-item-wrap--done' : ''}`} key={item.id}>
                <label className={`learning-item ${completed.has(item.id) ? 'learning-item--done' : ''}`}>
                  <input type="checkbox" checked={completed.has(item.id)} onChange={() => onToggle(item.id)}/><span className="custom-check"><Icon name="check" size={13}/></span>
                  <span className="learning-item-text">{item.text}</span><span className={`item-kind item-kind--${item.kind.toLowerCase()}`}>{item.kind}</span>
                </label>
                {showTools && (() => { const est = estimateItem(item); const status = itemStatus(completed.has(item.id), details); return <div className="item-meta"><span className={`item-level item-level--${est.level.toLowerCase()}`}>{est.level}</span><span>~{est.minutes} min</span><span className={`item-status item-status--${status.toLowerCase().replace(' ', '-')}`}>{status}</span>{details.touchedAt && <span>Reviewed {agoLabel(details.touchedAt)}</span>}</div>; })()}
                <button type="button" className={`item-tools-toggle${hasData ? ' has-data' : ''}${isDue ? ' is-due' : ''}`} aria-expanded={showTools} aria-label={`Study tools for ${item.text}`} onClick={() => setToolsOpen((current) => ({ ...current, [item.id]: !showTools }))}>{showTools ? '–' : '⋯'}</button>
                {showTools && <div className="item-learning-tools"><div className="item-tags"><span className="item-tag">{item.kind}</span><span className="item-tag">{cleanHeading(topic.title)}</span><span className="item-tag">{section.title}</span>{learningNote?.resources?.[0] && <a className="item-tag item-tag--link" href={learningNote.resources[0][1]} target="_blank" rel="noreferrer">{learningNote.resources[0][0]} ↗</a>}</div>
                  <label className="confidence-control"><span>Confidence</span><select aria-label={`Confidence for ${item.text}`} value={details.confidence || ''} onChange={(event) => onUpdateItem(item.id, { confidence: event.target.value })}><option value="">Rate confidence</option><option value="learning">Learning</option><option value="practicing">Practicing</option><option value="confident">Confident</option></select></label>
                  <button className={`review-toggle ${details.reviewAt ? 'review-toggle--active' : ''}`} onClick={() => onUpdateItem(item.id, { reviewAt: details.reviewAt ? null : Date.now() + 3 * 24 * 60 * 60 * 1000 })}>{details.reviewAt ? (isDue ? 'Review due · clear' : 'Review scheduled · clear') : 'Need review · in 3 days'}</button>
                  <ItemNote label={item.text} placeholder={answerOutline(item)} value={details.note || ''} onChange={(note) => onUpdateItem(item.id, { note })}/>
                </div>}
              </div>;
            }) : <div className="empty-unit">This section is a reference overview. Its subtopics are tracked below.</div>}
          </div>}
        </article>;
      })}
      {!filteredTopics.length && <div className="empty-state"><span className="empty-icon"><Icon name="search" size={23}/></span><h3>No matching topics</h3><p>Try a shorter search or change the progress filter.</p><button className="text-button" onClick={() => { setSearch(''); setFilter('all'); }}>Clear search and filters</button></div>}
    </div>

    <div className="section-end-card">
      <span className="finish-mark"><Icon name="check" size={18}/></span>
      <div><strong>{stats.percent === 100 ? 'Section complete' : 'Keep the momentum'}</strong><p>{stats.percent === 100 ? 'You have marked every item in this section as complete.' : `${next ? `${next.item.text}` : 'You are all caught up.'}`}</p></div>
      <span className="finish-percent">{stats.percent}%</span>
    </div>
  </div>;
}
