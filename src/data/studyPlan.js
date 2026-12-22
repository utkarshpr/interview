// Turns the curriculum into a dated timetable: a morning block (learn) and a night block (practise).
// The plan depends only on the catalog and the saved settings, so ticking items never reshuffles days.
import { roadmap } from './roadmap.js';

export const BLOCK_MINUTES = 120;
export const DEFAULT_END = '2027-04-30';

export const dayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const toDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (key, count) => { const date = toDate(key); date.setDate(date.getDate() + count); return dayKey(date); };
export const daysBetween = (from, to) => Math.round((toDate(to) - toDate(from)) / 86400000);

// Holidays are {from, to} date keys, both inclusive.
export const onBreak = (breaks, date) => (breaks || []).some((range) => date >= range.from && date <= range.to);

export function itemMinutes(item) {
  if (item.kind === 'Exercise') return 20;
  if (item.kind === 'Concept') return 3;
  const text = item.text || '';
  if (text.length > 90 || /design|architect|trade-?off|scal|consisten|concurren|distributed|internals|optimi|failure|deadlock/i.test(text)) return 8;
  return /differen|compare|\bvs\b|why|how|when/i.test(text) ? 5 : 3;
}

// The step order of Striver's A2Z DSA sheet, using the app's `a2z-a2z-*` topics.
const DSA_ORDER = ['beginner-problems', 'maths', 'hashing', 'sorting', 'arrays', 'binary-search', 'strings', 'linked-lists', 'recursion-and-backtracking', 'bit-manipulation', 'stack-and-queue', 'sliding-window-and-two-pointers', 'heaps', 'greedy-algorithms', 'binary-trees', 'binary-search-trees', 'graphs', 'dynamic-programming', 'tries', 'advanced-string-algorithms'];
const dsaStep = (entry) => DSA_ORDER.indexOf(entry.topicId.replace('a2z-a2z-', ''));

// Roadmap topics first (in week order), then everything the roadmap does not mention.
function orderedTopics(catalog) {
  const seen = new Set();
  const out = [];
  const add = (section, topic) => { if (section && topic && !seen.has(topic.id)) { seen.add(topic.id); out.push({ section, topic }); } };
  roadmap.forEach((week) => week.topicRefs.forEach(([s, t]) => add(catalog.sections[s], catalog.sections[s]?.topics[t])));
  catalog.sections.forEach((section) => section.topics.forEach((topic) => add(section, topic)));
  return out;
}

// Splits a queue into `days` slices of roughly equal study time, keeping the order.
function slice(queue, days) {
  const total = queue.reduce((sum, entry) => sum + entry.minutes, 0);
  const out = Array.from({ length: days }, () => []);
  let spent = 0;
  for (const entry of queue) {
    const index = Math.min(days - 1, Math.floor((spent + entry.minutes / 2) / (total / days)));
    out[index].push(entry);
    spent += entry.minutes;
  }
  return out;
}

export function buildPlan(catalog, { startDate, endDate, doneBefore = [], breaks = [] }) {
  const skip = new Set(doneBefore);
  const theory = [], coding = [], build = [];
  orderedTopics(catalog).forEach(({ section, topic }) => topic.items.forEach((item) => {
    // The DSA sheet replaces the older "... interview problems" lists in the timetable.
    if (skip.has(item.id) || topic.id.startsWith('problem-bank-')) return;
    const entry = { id: item.id, text: item.text, kind: item.kind, minutes: itemMinutes(item), sectionId: section.id, topicId: topic.id, topic: topic.title };
    if (item.kind !== 'Exercise') theory.push(entry);
    else (topic.id.startsWith('a2z-') ? coding : build).push(entry);
  }));

  coding.sort((a, b) => dsaStep(a) - dsaStep(b));

  // Size the plan as if there were no holidays, then skip over holiday dates. A holiday therefore
  // moves later work back without changing which items belong to which study day.
  const span = Math.max(14, daysBetween(startDate, endDate) + 1);
  const revisionDays = Math.min(14, Math.floor(span / 5));
  let learnTarget = 0;
  for (let index = 0; index < span - revisionDays; index += 1) if (toDate(addDays(startDate, index)).getDay() !== 0) learnTarget += 1;

  const days = [];
  let studied = 0, learned = 0;
  for (let date = startDate; learned < learnTarget || studied < span; date = addDays(date, 1)) {
    let type = 'off';
    if (!onBreak(breaks, date)) {
      studied += 1;
      type = learned >= learnTarget ? 'final' : toDate(date).getDay() === 0 ? 'weekly' : 'learn';
      if (type === 'learn') learned += 1;
    }
    days.push({ date, number: studied, type, morning: [], night: [] });
  }
  const learning = days.filter((day) => day.type === 'learn');
  const morning = slice(theory, learning.length);
  const codingSlices = slice(coding, learning.length);
  const buildSlices = slice(build, learning.length);
  learning.forEach((day, index) => { day.morning = morning[index]; day.night = [...codingSlices[index], ...buildSlices[index]]; });
  const average = (queues) => Math.round(queues.reduce((sum, entry) => sum + entry.minutes, 0) / Math.max(1, learning.length));
  return { days, studyDays: studied, endDate: days.at(-1).date, learningDays: learning.length, morningLoad: average(theory), nightLoad: average([...coding, ...build]) };
}

// Fixed activities that are not curriculum items. `view` links to the matching tool in the app.
export function routines(day) {
  if (day.type === 'off') return { title: 'Holiday', morning: [], night: [] };
  if (day.type === 'weekly') return {
    title: 'Weekly revision day',
    morning: [['review', 'Revise everything you found hard this week', 60, 'flashcards'], ['catchup', 'Finish anything left over in Catch up', 45], ['notes', 'Write one page of notes from memory', 15, 'notes']],
    night: [['mock', 'Take one timed mock interview', 60, 'mock'], ['design', 'Sketch one system on the HLD whiteboard', 45, 'hldboard'], ['plan', 'Look at next week and note weak areas', 15, 'insights']],
  };
  if (day.type === 'final') return {
    title: 'Interview sprint',
    morning: [['flash', 'Flashcard review', 45, 'flashcards'], ['answers', 'Answer 8 interview questions out loud', 60, 'practice'], ['weak', 'Re-read your weakest area', 15, 'insights']],
    night: [['mock', 'Full mock interview', 60, 'mock'], ['design', 'One HLD or LLD problem, end to end', 45, day.number % 2 ? 'hldboard' : 'lld'], ['code', 'Two timed coding problems', 15, 'coding']],
  };
  return {
    title: 'Learn and practise',
    morning: [['recall', 'Warm up: recall yesterday without looking', 10, 'flashcards']],
    night: [['wrap', 'Wrap up: save one note about today', 10, 'notes']],
  };
}

// A calendar file with the two daily study blocks, so a phone can do the reminding.
export function calendarFile({ startDate, endDate, morningTime, nightTime, breaks = [] }) {
  const stamp = (date, time) => `${date.replaceAll('-', '')}T${time.replace(':', '')}00`;
  const until = `${endDate.replaceAll('-', '')}T235959`;
  const skipped = [];
  for (let date = startDate; date <= endDate; date = addDays(date, 1)) if (onBreak(breaks, date)) skipped.push(date);
  const event = (name, time, uid) => ['BEGIN:VEVENT', `UID:${uid}@backend-atlas`, `DTSTAMP:${stamp(startDate, '00:00')}`, `DTSTART:${stamp(startDate, time)}`, 'DURATION:PT2H', `RRULE:FREQ=DAILY;UNTIL=${until}`, ...(skipped.length ? [`EXDATE:${skipped.map((date) => stamp(date, time)).join(',')}`] : []), `SUMMARY:${name}`, 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', `DESCRIPTION:${name} starts in 10 minutes`, 'END:VALARM', 'END:VEVENT'];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Backend Atlas//Study plan//EN', ...event('Backend Atlas: morning learning', morningTime, 'morning'), ...event('Backend Atlas: night practice', nightTime, 'night'), 'END:VCALENDAR'].join('\r\n');
}
