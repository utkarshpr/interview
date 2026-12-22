import { useEffect, useState } from 'react';
import { roadmap } from '../data/roadmap.js';
import { resolvePrerequisites } from '../data/prerequisites.js';
import { fmt, Icon, ProgressBar, cleanHeading } from './shared.jsx';

export function RoadmapView({ catalog, completed, itemData, now, onOpenTopic }) {
  const weeks = roadmap.map((week) => ({
    ...week,
    topics: week.topicRefs.map(([sectionIndex, topicIndex]) => ({ section: catalog.sections[sectionIndex], topic: catalog.sections[sectionIndex]?.topics[topicIndex] })).filter((entry) => entry.section && entry.topic),
  }));
  const allTopics = [...new Map(weeks.flatMap((week) => week.topics.map(({ topic }) => [topic.id, topic]))).values()];
  const total = allTopics.reduce((sum, topic) => sum + topic.items.length, 0);
  const done = allTopics.reduce((sum, topic) => sum + topic.items.filter((item) => completed.has(item.id)).length, 0);
  const percent = total ? Math.round(done / total * 100) : 0;
  const weekStats = weeks.map((week) => {
    const items=week.topics.flatMap(({topic})=>topic.items);
    const completedItems=items.filter((item)=>completed.has(item.id)).length;
    return {...week,items,completedItems,complete:items.length > 0 && completedItems === items.length};
  });
  const currentWeek = weekStats.find((week) => !week.complete) || weekStats.at(-1);
  const nextTopic = weekStats.flatMap((week) => week.topics.map((entry)=>({...entry,week:week.week}))).find(({topic})=>topic.items.some((item)=>!completed.has(item.id)));
  let recommended = nextTopic;
  let recommendationReason = 'Continue the weekly sequence';
  if (nextTopic) {
    const missingPrerequisite=resolvePrerequisites(catalog,nextTopic.section.id,nextTopic.topic.id).find(({topic})=>topic.items.some((item)=>!completed.has(item.id)));
    if (missingPrerequisite) {
      const dueItem=missingPrerequisite.topic.items.find((item)=>itemData[item.id]?.reviewAt && itemData[item.id].reviewAt <= now);
      recommended={...missingPrerequisite,week:nextTopic.week};
      recommendationReason=dueItem ? 'Review a due prerequisite before moving on' : `Prerequisite for Week ${nextTopic.week}`;
    } else {
      const reviewItem=nextTopic.topic.items.find((item)=>itemData[item.id]?.reviewAt && itemData[item.id].reviewAt <= now);
      const unsureItem=nextTopic.topic.items.find((item)=>['learning','practicing'].includes(itemData[item.id]?.confidence));
      if (reviewItem || unsureItem) recommendationReason=reviewItem ? 'A topic review is due' : 'Revisit a low-confidence area';
    }
  }
  const [expandedWeek,setExpandedWeek]=useState(currentWeek?.week || 1);
  useEffect(()=>{if(currentWeek)setExpandedWeek(currentWeek.week);},[currentWeek?.week]);
  return <div className="page-content roadmap-page">
    <section className="roadmap-hero">
      <div><div className="eyebrow"><span className="eyebrow-mark"/> LEARNING SEQUENCE</div><h1>Your 24-week backend roadmap</h1><p>One suggested sequence through the topics already in your curriculum. Each week links to the original section, so progress stays in one place.</p></div>
      <div className="roadmap-overall"><strong>{percent}<small>%</small></strong><ProgressBar value={percent} muted/><span>{fmt.format(done)} of {fmt.format(total)} roadmap items complete</span></div>
    </section>
    <div className="roadmap-note"><strong>Suggested pace</strong><span>Plan for about three hours a day, five days a week. Adjust the pace to fit your schedule; your completion tracking works across both roadmap and section views.</span></div>
    {recommended && <section className="adaptive-recommendation"><div><span className="eyebrow eyebrow--muted">YOUR NEXT STEP · WEEK {recommended.week}</span><h2>{cleanHeading(recommended.topic.title)}</h2><p>{recommendationReason}. {recommended.section.title}</p></div><button className="primary-button" onClick={()=>onOpenTopic(recommended.section.id,recommended.topic.id)}>Open topic <Icon name="arrow" size={15}/></button></section>}
    <div className="roadmap-phase-labels"><span>01–06 · Go foundations</span><span>07–12 · Data systems</span><span>13–19 · Infrastructure</span><span>20–24 · System design</span></div>
    <div className="roadmap-list">{weeks.map((week) => {
      const weekItems = week.topics.flatMap(({ topic }) => topic.items);
      const weekDone = weekItems.filter((item) => completed.has(item.id)).length;
      const weekPercent = weekItems.length ? Math.round(weekDone / weekItems.length * 100) : 0;
      const open = expandedWeek === week.week;
      return <article className={`roadmap-week ${open ? 'roadmap-week--open' : ''} ${currentWeek?.week === week.week ? 'roadmap-week--current' : ''}`} key={week.week}>
        <button className="roadmap-week-header" onClick={() => setExpandedWeek(open ? null : week.week)} aria-expanded={open}>
          <span className="roadmap-week-number">{String(week.week).padStart(2,'0')}</span><span className="roadmap-week-copy"><strong>Week {week.week} · {week.title}{currentWeek?.week === week.week && <em>This week</em>}</strong><small>{week.focus}</small></span><span className="roadmap-week-meter"><i style={{width:`${weekPercent}%`}}/></span><span className="roadmap-week-count">{weekDone}/{weekItems.length}</span><span className="roadmap-chevron"><Icon name="chevron" size={17}/></span>
        </button>
        {open && <div className="roadmap-week-content"><p>{week.focus}</p>{week.topics.map(({ section, topic }) => {
          const itemDone = topic.items.filter((item) => completed.has(item.id)).length;
          const topicPercent = topic.items.length ? Math.round(itemDone / topic.items.length * 100) : 0;
          return <button className="roadmap-topic-link" key={`${section.id}-${topic.id}`} onClick={() => onOpenTopic(section.id, topic.id)}><span className={`roadmap-topic-check ${topicPercent === 100 ? 'roadmap-topic-check--done' : ''}`}>{topicPercent === 100 ? <Icon name="check" size={12}/> : ''}</span><span><strong>{cleanHeading(topic.title)}</strong><small>{section.title}</small></span><span className="roadmap-topic-progress">{itemDone}/{topic.items.length}</span><Icon name="arrow" size={14}/></button>;
        })}</div>}
      </article>;
    })}</div>
  </div>;
}
