import { useCloudSync } from './sync/useCloudSync.js';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { roadmap } from './data/roadmap.js';
import { BackupView, CalendarView, CloudSyncPanel, CodingPracticeView, FlashcardsView, DatabaseCheckView, InsightsView, MockInterviewView, NotesView, PracticeView } from './FeatureViews.jsx';
import { DailyPlanView, defaultPlanSettings, usePlan } from './DailyPlan.jsx';
import { onBreak } from './data/studyPlan.js';
import { HomeView } from './Home.jsx';
import { enableBiometric, disableBiometric, useBiometric } from './biometric.js';
import { LazyMotion, MotionConfig, domAnimation, m as motion } from 'framer-motion';
import { BookOpen, Download, Menu, Moon, Sun, X, CalendarDays, ChartNoAxesCombined, ChevronDown, Cloud, Code2, Database, Layers3, LayoutDashboard, CalendarCheck, House, LockKeyhole, LogOut, Map as MapIcon, Mic2, Network, PencilLine, Repeat2, StickyNote } from 'lucide-react';
import { localDay, Icon, getStats } from './views/shared.jsx';
import { AdminGate } from './views/AdminGate.jsx';
import { RoadmapView } from './views/RoadmapView.jsx';
import { CommandPalette } from './views/CommandPalette.jsx';
import { Dashboard } from './views/Dashboard.jsx';
import { SectionView } from './views/SectionView.jsx';
const HLDWhiteboard = lazy(() => import('./DesignViews.jsx').then((module) => ({ default: module.HLDWhiteboard })));
const LLDStudio = lazy(() => import('./DesignViews.jsx').then((module) => ({ default: module.LLDStudio })));

const STORAGE_KEY = 'backend-atlas.progress.v1';

const navGroups = [
  { id:'today', label:'Today', items:[['home','Home',House],['daily','Timetable',CalendarCheck]] },
  { id:'learn', label:'Learn', items:[['overview','Curriculum',LayoutDashboard],['roadmap','Roadmap',MapIcon]] },
  { id:'practice', label:'Practise', items:[['practice','Practice answers',PencilLine],['coding','Coding',Code2],['mock','Mock interview',Mic2],['flashcards','Flashcards',Layers3]] },
  { id:'design', label:'Design', items:[['hldboard','HLD whiteboard',Network],['lld','LLD practice',Repeat2]] },
  { id:'track', label:'Progress', items:[['insights','Insights',ChartNoAxesCombined],['notes','Notes',StickyNote],['calendar','Calendar',CalendarDays]] },
  { id:'data', label:'Settings', items:[['dbcheck','Database status',Database],['backup','Backup & sync',Cloud]] },
];
const tabBar = [['home','Today',House],['overview','Learn',LayoutDashboard],['coding','Practise',Code2],['insights','Progress',ChartNoAxesCombined]];

const filters = [
  { id:'none', name:'None' },
  { id:'pixel', name:'Pixel' },
  { id:'glass', name:'Glass' },
  { id:'crt', name:'CRT' },
  { id:'grain', name:'Grain' },
  { id:'neon', name:'Neon' },
  { id:'mono', name:'Mono' },
];

const NAV_GROUPS_KEY = 'backend-atlas.navgroups.v2';

const themes = [
  { id:'light', name:'Light', colors:['#f4f6f9','#2f7d5b'] },
  { id:'sage', name:'Evergreen', colors:['#101b18','#8ccaa0'] },
  { id:'ocean', name:'Deep Ocean', colors:['#111a28','#80b7ec'] },
  { id:'violet', name:'Amethyst', colors:['#191626','#b19cf1'] },
  { id:'ember', name:'Copper', colors:['#211814','#edb080'] },
  { id:'midnight', name:'Midnight', colors:['#0d131d','#87aef7'] },
];

function readStore() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (parsed?.profiles?.length) {
      // One-time: move saved profiles to the Evergreen login look (user can still change it in the theme picker).
      parsed.profiles = parsed.profiles.map((entry) => entry.preferences?.loginLook ? entry : { ...entry, preferences: { ...(entry.preferences || {}), theme: 'sage', gradient: null, loginLook: true } });
      return parsed;
    }
  } catch { /* Start with an empty local profile. */ }
  return {
    activeProfileId: 'local-default',
    profiles: [{ id: 'local-default', name: 'My learning plan', completed: [], itemData: {}, sessions: [], activeSession: null }],
  };
}

function App() {
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    fetch('/catalog.json')
      .then((response) => {
        if (!response.ok) throw new Error('Curriculum could not be loaded');
        return response.json();
      })
      .then(setCatalog)
      .catch(() => setLoadError(true));
  }, []);
  if (loadError) return <div className="load-screen"><div className="load-card"><span className="brand-mark"><span/><span/><span/><span/></span><h1>Backend Atlas</h1><p>We couldn’t load the curriculum. Refresh the page to try again.</p></div></div>;
  if (!catalog) return <div className="load-screen"><div className="load-card"><span className="brand-mark"><span/><span/><span/><span/></span><h1>Backend Atlas</h1><p>Preparing your learning map…</p><span className="loading-bar"><i/></span></div></div>;
  return <LazyMotion features={domAnimation}><MotionConfig reducedMotion="user"><AdminGate>{(onLogout)=><LearningApp catalog={catalog} onLogout={onLogout}/>}</AdminGate></MotionConfig></LazyMotion>;
}

function LearningApp({ catalog, onLogout }) {
  const [store, setStore] = useState(readStore);
  const sync = useCloudSync(store, setStore);
  const [activeSectionId, setActiveSectionId] = useState(null);
  const [activeView, setActiveView] = useState('home');
  const [expandedTopicId, setExpandedTopicId] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileMode, setProfileMode] = useState('create');
  const [profileDraft, setProfileDraft] = useState('');
  const [profileMenu, setProfileMenu] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const bio = useBiometric();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState(() => {
    try { return { today:true, learn:true, practice:true, design:false, track:false, data:false, ...JSON.parse(localStorage.getItem(NAV_GROUPS_KEY)) }; } catch { return { today:true, learn:true, practice:true, design:false, track:false, data:false }; }
  });
  const toggleGroup = (id) => setOpenGroups((current) => ({ ...current, [id]: !current[id] }));
  useEffect(() => { try { localStorage.setItem(NAV_GROUPS_KEY, JSON.stringify(openGroups)); } catch { /* ignore */ } }, [openGroups]);
  useEffect(() => {
    const group = navGroups.find((entry) => entry.items.some(([view]) => view === activeView));
    if (group) setOpenGroups((current) => current[group.id] ? current : { ...current, [group.id]: true });
  }, [activeView]);
  useEffect(() => {
    if (!themeOpen && !userMenu) return undefined;
    const close = (event) => { if (!event.target.closest('.theme-menu-wrap, .user-menu-wrap')) { setThemeOpen(false); setUserMenu(false); } };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [themeOpen, userMenu]);
  const [installEvent, setInstallEvent] = useState(null);
  useEffect(() => {
    const onPrompt = (event) => { event.preventDefault(); setInstallEvent(event); };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  async function installApp() {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice.catch(() => {});
    setInstallEvent(null);
  }
  const [clock, setClock] = useState(Date.now());
  const [reminderMessage, setReminderMessage] = useState('');
  const searchRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }, [store]);


  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const profile = store.profiles.find((entry) => entry.id === store.activeProfileId) || store.profiles[0];
  // The app redraws each second only for a mock interview countdown; otherwise twice a minute.
  useEffect(() => {
    setClock(Date.now());
    const timer = window.setInterval(() => setClock(Date.now()), profile?.activeInterview ? 1000 : 30000);
    return () => window.clearInterval(timer);
  }, [profile?.activeInterview?.id, profile?.activeSession]);
  const systemTheme = 'sage';
  const theme = themes.some((entry) => entry.id === profile?.preferences?.theme) ? profile.preferences.theme : systemTheme;
  const fx = filters.some((entry) => entry.id === profile?.preferences?.fx) ? profile.preferences.fx : 'none';
  const isLight = theme === 'light';
  const lastDarkTheme = profile?.preferences?.lastDarkTheme || 'midnight';
  function toggleColorMode() {
    if (isLight) updatePreferences({ theme: lastDarkTheme });
    else updatePreferences({ theme: 'light', lastDarkTheme: theme });
  }
  useEffect(() => {
    document.documentElement.dataset.colorMode = isLight ? 'light' : 'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isLight ? '#f4f6f9' : '#0d1117');
  }, [isLight]);
  useEffect(() => {
    if (!navOpen) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setNavOpen(false); };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, [navOpen]);
  const completed = useMemo(() => new Set(profile?.completed || []), [profile]);
  const activeSection = catalog.sections.find((section) => section.id === activeSectionId);
  const allStats = useMemo(() => {
    const total = catalog.sections.reduce((sum, section) => sum + section.itemCount, 0);
    const done = catalog.sections.reduce((sum, section) => sum + getStats(section, completed).done, 0);
    return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
  }, [completed]);
  const completedSections = catalog.sections.filter((section) => getStats(section, completed).percent === 100 && section.itemCount > 0).length;
  const activeTopics = catalog.sections.flatMap((section) => section.topics).filter((topic) => {
    const count = topic.items.filter((item) => completed.has(item.id)).length;
    return count > 0 && count < topic.items.length;
  }).length;
  const nextItem = catalog.sections.flatMap((section) => section.topics.flatMap((topic) => topic.items.map((item) => ({ ...item, section, topic })))).find((item) => !completed.has(item.id));
  const reviewItems = catalog.sections.flatMap((section) => section.topics.flatMap((topic) => topic.items.map((item) => ({ ...item, section, topic })))).filter((item) => {
    const reviewAt = profile?.itemData?.[item.id]?.reviewAt;
    return reviewAt && reviewAt <= clock;
  });
  const weakItems = catalog.sections.flatMap((section) => section.topics.flatMap((topic) => topic.items.map((item) => ({ ...item, section, topic })))).filter((item) => ['learning', 'practicing'].includes(profile?.itemData?.[item.id]?.confidence) && !completed.has(item.id));
  const todayKey = localDay();
  const activeTodayMinutes = profile?.activeSession && localDay(new Date(profile.activeSession)) === todayKey ? Math.max(0, Math.floor((clock-profile.activeSession)/60000)) : 0;
  const todayMinutes = (profile?.sessions || []).filter((session) => session.date === todayKey).reduce((sum, session) => sum + session.minutes, 0) + activeTodayMinutes;
  const totalMinutes = (profile?.sessions || []).reduce((sum, session) => sum + session.minutes, 0) + (profile?.activeSession ? Math.max(0, Math.floor((clock - profile.activeSession) / 60000)) : 0);
  const studiedDays = new Set((profile?.sessions || []).map((session) => session.date));
  if (activeTodayMinutes > 0) studiedDays.add(todayKey);
  const streakAnchor = new Date();
  if (!studiedDays.has(todayKey)) streakAnchor.setDate(streakAnchor.getDate()-1);
  let studyStreak = 0;
  while (studiedDays.has(localDay(streakAnchor))) { studyStreak += 1; streakAnchor.setDate(streakAnchor.getDate()-1); }

  useEffect(() => {
    if (profile?.activeInterview && clock >= profile.activeInterview.startedAt + profile.activeInterview.durationMs) finishInterview();
  }, [clock, profile?.activeInterview?.startedAt, profile?.activeInterview?.durationMs]);

  useEffect(() => {
    const prefs = profile?.preferences || {};
    if (!prefs.reminderEnabled || onBreak(prefs.plan?.breaks, todayKey) || !('Notification' in window) || Notification.permission !== 'granted' || prefs.lastReminderDay === todayKey) return;
    const timeNow = new Date();
    const currentTime = `${String(timeNow.getHours()).padStart(2,'0')}:${String(timeNow.getMinutes()).padStart(2,'0')}`;
    const target = 240;
    if (currentTime >= (prefs.reminderTime || '19:00') && todayMinutes < target) {
      new Notification('Backend Atlas study reminder', { body:`You have studied ${todayMinutes} of your ${target} minute goal today.` });
      setStore((current) => ({ ...current, profiles:current.profiles.map((entry) => entry.id === current.activeProfileId ? { ...entry, preferences:{ ...(entry.preferences || {}), lastReminderDay:todayKey } } : entry) }));
    }
  }, [clock, profile?.preferences?.plan?.breaks, profile?.preferences?.reminderEnabled, profile?.preferences?.reminderTime, profile?.preferences?.dailyGoalMinutes, todayMinutes, todayKey]);

  const savedPlan = profile?.preferences?.plan;
  const planSettings = useMemo(() => savedPlan || defaultPlanSettings(completed), [savedPlan, profile?.id]);
  useEffect(() => { if (!savedPlan) updatePreferences({ plan: planSettings }); }, [savedPlan, profile?.id]);
  const updatePlan = (patch) => updatePreferences({ plan: { ...planSettings, ...patch } });
  const plan = usePlan(catalog, planSettings);
  const todayPlan = plan.days.find((day) => day.date === localDay());
  const studyDays = useMemo(() => new Map(plan.days.map((day) => [day.date, day.type])), [plan]);
  const topicNotes = useMemo(() => activeView !== 'notes' ? [] : catalog.sections.flatMap((section) => section.topics.flatMap((topic) => topic.items.filter((item) => profile?.itemData?.[item.id]?.note?.trim()).map((item) => ({ id: item.id, text: item.text, note: profile.itemData[item.id].note, topic: topic.title, sectionId: section.id, topicId: topic.id })))), [activeView, catalog, profile?.itemData]);
  const todayIds = useMemo(() => new Set(todayPlan ? [...todayPlan.morning, ...todayPlan.night].map((item) => item.id) : []), [todayPlan]);

  function toggleItem(itemId) {
    setStore((current) => {
      const selected = current.profiles.find((entry) => entry.id === current.activeProfileId);
      const set = new Set(selected.completed || []);
      if (set.has(itemId)) set.delete(itemId); else set.add(itemId);
      return { ...current, profiles: current.profiles.map((entry) => entry.id === selected.id ? { ...entry, completed: [...set], itemData: { ...(entry.itemData || {}), [itemId]: { ...(entry.itemData?.[itemId] || {}), touchedAt: Date.now() } } } : entry) };
    });
  }

  function updateItemData(itemId, patch) {
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => entry.id === current.activeProfileId ? { ...entry, itemData: { ...(entry.itemData || {}), [itemId]: { ...(entry.itemData?.[itemId] || {}), ...patch, touchedAt: Date.now() } } } : entry) }));
  }

  function savePracticeAnswer(itemId, answer) {
    updateItemData(itemId, { answer });
  }

  function saveCodingWork(itemId, coding) {
    updateItemData(itemId, { coding });
  }

  function updatePreferences(patch) {
    setStore((current) => ({...current,profiles:current.profiles.map((entry) => entry.id === current.activeProfileId ? {...entry,preferences:{...(entry.preferences || {}),...patch}} : entry)}));
  }

  function updateProfileData(key, value) {
    setStore((current) => ({...current,profiles:current.profiles.map((entry) => entry.id === current.activeProfileId ? {...entry,[key]:value} : entry)}));
  }

  async function setDailyReminder(enabled) {
    if (!enabled) { updatePreferences({reminderEnabled:false}); setReminderMessage('Daily reminder is off.'); return; }
    if (!('Notification' in window)) { setReminderMessage('This browser does not support notifications.'); return; }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') { setReminderMessage('Allow notifications in your browser to enable reminders.'); return; }
    updatePreferences({reminderEnabled:true});
    setReminderMessage('Daily reminder enabled while Backend Atlas is open.');
  }

  function startInterview(pool, count, minutes) {
    const candidates = [...pool];
    for (let index = candidates.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [candidates[index], candidates[swap]] = [candidates[swap], candidates[index]];
    }
    const questions = candidates.slice(0, count);
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => entry.id === current.activeProfileId ? { ...entry, activeInterview: { id:`mock-${Date.now()}`, startedAt:Date.now(), durationMs:minutes * 60000, questions, answers:{}, currentIndex:0 } } : entry) }));
  }

  function updateInterview(change) {
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => {
      if (entry.id !== current.activeProfileId || !entry.activeInterview) return entry;
      const interview = entry.activeInterview;
      if (change.type === 'next') return { ...entry, activeInterview: { ...interview, currentIndex: Math.min(interview.currentIndex + 1, interview.questions.length - 1) } };
      const prior = interview.answers[change.itemId] || {};
      const value = change.type === 'answer' ? { ...prior, text:change.value }
        : change.type === 'rating' ? { ...prior, rating:change.value }
          : change.type === 'rubric' ? { ...prior, rubric:{ ...(prior.rubric || {}), [change.dimension]:change.value } }
            : prior;
      return { ...entry, activeInterview: { ...interview, answers: { ...interview.answers, [change.itemId]:value } } };
    }) }));
  }

  function finishInterview() {
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => {
      if (entry.id !== current.activeProfileId || !entry.activeInterview) return entry;
      const interview = entry.activeInterview;
      const endedAt = Date.now();
      const questions = interview.questions.map((question) => ({ ...question, answer:interview.answers[question.id]?.text || '', rating:interview.answers[question.id]?.rating || null, rubric:interview.answers[question.id]?.rubric || {} }));
      return { ...entry, activeInterview:null, mockHistory:[...(entry.mockHistory || []), { id:interview.id, endedAt, durationMinutes:Math.max(1,Math.round((endedAt-interview.startedAt)/60000)), questions }] };
    }) }));
    setActiveView('mock');
  }

  function importProfile(imported) {
    setStore((current) => ({ ...current, profiles:current.profiles.map((entry) => entry.id === current.activeProfileId ? { ...entry, ...imported, id:entry.id, activeInterview:null } : entry) }));
  }

  function startSession() {
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => entry.id === current.activeProfileId && !entry.activeSession ? { ...entry, activeSession: Date.now() } : entry) }));
  }

  function finishSession() {
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => {
      if (entry.id !== current.activeProfileId || !entry.activeSession) return entry;
      const minutes = Math.max(1, Math.round((Date.now() - entry.activeSession) / 60000));
      return { ...entry, activeSession: null, sessions: [...(entry.sessions || []), { date: localDay(), minutes, endedAt: Date.now() }] };
    }) }));
  }

  function openSection(sectionId) {
    setActiveView('curriculum');
    setActiveSectionId(sectionId);
    setExpandedTopicId(null);
    setSearch('');
    setFilter('all');
    setProfileMenu(false);
  }

  function openOverview() {
    setActiveSectionId(null);
    setActiveView('overview');
    setSearch('');
    setProfileMenu(false);
  }

  function openFeature(view) {
    setActiveSectionId(null);
    setActiveView(view);
    setProfileMenu(false);
  }

  function openTopic(sectionId, topicId) {
    openSection(sectionId);
    setExpandedTopicId(topicId);
    requestAnimationFrame(() => document.getElementById(`topic-${topicId}`)?.scrollIntoView({ behavior:'smooth', block:'center' }));
  }

  function startNext() {
    if (!nextItem) return;
    openSection(nextItem.section.id);
    setExpandedTopicId(nextItem.topic.id);
    requestAnimationFrame(() => document.getElementById(`topic-${nextItem.topic.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  function saveProfileName() {
    const clean = profileDraft.trim();
    if (!clean) return;
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => entry.id === current.activeProfileId ? { ...entry, name: clean } : entry) }));
    setProfileOpen(false);
  }

  function createProfile() {
    const clean = profileDraft.trim();
    if (!clean) return;
    const id = `local-${Date.now()}`;
    setStore((current) => ({ activeProfileId: id, profiles: [...current.profiles, { id, name: clean, completed: [], itemData: {}, sessions: [], activeSession: null }] }));
    setProfileOpen(false);
    setActiveSectionId(null);
    setActiveView('home');
    setExpandedTopicId(null);
    setProfileDraft('');
  }

  function switchProfile(id) {
    setStore((current) => ({ ...current, activeProfileId: id }));
    setProfileMenu(false);
    setActiveSectionId(null);
    setActiveView('home');
    setExpandedTopicId(null);
  }

  function resetProgress() {
    if (!window.confirm(`Clear all progress for ${profile.name}? This only affects this local profile.`)) return;
    setStore((current) => ({ ...current, profiles: current.profiles.map((entry) => entry.id === current.activeProfileId ? { ...entry, completed: [], itemData: {}, sessions: [], activeSession: null, activeInterview: null, mockHistory: [], todos: [] } : entry) }));
  }

  return (
    <div className="app-shell" data-theme={theme} data-fx={fx !== 'none' ? fx : undefined}>
      <aside id="app-sidebar" className={`sidebar${navOpen ? ' is-open' : ''}`} onClick={(event) => { if (event.target.closest('.nav-link, .brand')) setNavOpen(false); }}>
        <button className="brand" onClick={() => openFeature('home')} aria-label="Go to home">
          <span className="brand-mark"><span /><span /><span /><span /></span>
          <span className="brand-copy"><strong>Backend Atlas</strong><small>V2 · Senior engineer workspace</small></span>
        </button>
        {navGroups.map((group) => <div className="nav-group" key={group.id}>
          <button className="nav-group-toggle" aria-expanded={!!openGroups[group.id]} onClick={() => toggleGroup(group.id)}><span>{group.label}</span><ChevronDown size={13} className={openGroups[group.id] ? '' : 'is-collapsed'}/></button>
          {openGroups[group.id] && <div className="nav-group-items">{group.items.map(([view, label, Mark]) => <button key={view} className={`nav-link feature-nav ${activeView === view ? 'is-active' : ''}`} onClick={() => openFeature(view)}><span className="feature-nav-mark"><Mark size={15}/></span><span>{label}</span></button>)}</div>}
          {group.id === 'learn' && openGroups.learn && <nav className="section-nav" aria-label="Curriculum sections">
          {catalog.sections.map((section, index) => {
            const stats = getStats(section, completed);
            return <button key={section.id} className={`nav-link nav-link--section ${activeSectionId === section.id ? 'is-active' : ''}`} onClick={() => openSection(section.id)}>
              <span className={`section-number section-number--${index + 1}`}>{String(index + 1).padStart(2, '0')}</span>
              <span className="nav-section-copy"><span>{section.title}</span><small>{stats.done} of {stats.total} complete</small></span>
              <span className="nav-mini-progress" aria-label={`${stats.percent}% complete`}><i style={{ '--progress': `${stats.percent * 3.6}deg` }} /></span>
            </button>;
          })}
          </nav>}
        </div>)}
        <div className="sidebar-bottom">
          <button className="profile-button" onClick={() => setProfileMenu((value) => !value)}>
            <span className="avatar">{(profile?.name || 'M').slice(0, 1).toUpperCase()}</span>
            <span className="profile-copy"><strong>{profile?.name || 'My learning plan'}</strong><small>Local profile</small></span>
            <Icon name="chevron" size={15}/>
          </button>
          {profileMenu && <div className="profile-popover">
            <div className="popover-heading">Switch learner</div>
            {store.profiles.map((entry) => <button key={entry.id} className="profile-option" onClick={() => switchProfile(entry.id)}><span className="avatar avatar--small">{entry.name.slice(0, 1).toUpperCase()}</span><span>{entry.name}</span>{entry.id === profile.id && <Icon name="check" size={15}/>}</button>)}
            <button className="new-profile" onClick={() => { setProfileMode('create'); setProfileDraft(''); setProfileOpen(true); setProfileMenu(false); }}><Icon name="plus" size={15}/> Add learner profile</button>
            <button className="new-profile" onClick={() => { setProfileMode('rename'); setProfileDraft(profile.name); setProfileOpen(true); setProfileMenu(false); }}><Icon name="user" size={15}/> Rename this profile</button>
            <button className="new-profile new-profile--danger" onClick={() => { setProfileMenu(false); resetProgress(); }}><Icon name="reset" size={15}/> Reset this profile</button>
          </div>}
        </div>
      </aside>

      <div className={`nav-backdrop${navOpen ? ' is-visible' : ''}`} onClick={() => setNavOpen(false)} aria-hidden="true" />
      <main className="main-area">
        <header className="topbar">
          <button className="nav-toggle" aria-label={navOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={navOpen} aria-controls="app-sidebar" onClick={() => setNavOpen((value) => !value)}>{navOpen ? <X size={20}/> : <Menu size={20}/>}</button>
          <div className="breadcrumbs"><span>Learning workspace</span><b>/</b><strong>{activeSection ? activeSection.title : ({ home:'Home', daily:'Timetable', roadmap:'24-week roadmap', practice:'Practice answers', coding:'Coding practice', mock:'Mock interview', flashcards:'Flashcards', notes:'Notes', calendar:'Interview & event calendar', dbcheck:'Database status', hldboard:'HLD whiteboard', lld:'LLD practice', insights:'Progress insights', backup:'Backup & sync' }[activeView] || 'Curriculum overview')}</strong></div>
          <div className="top-actions">
            {sync.status !== 'off' && <button type="button" className={`sync-chip sync-chip--${sync.status}`} onClick={() => openFeature('backup')} title={sync.message} aria-label={`Sync: ${sync.message}`}><i/><span>{{ synced: 'Synced', syncing: 'Syncing', offline: 'Offline', error: 'Sync problem' }[sync.status]}</span></button>}
            {installEvent && <button className="install-button" onClick={installApp} title="Install Backend Atlas as an app"><Download size={15}/><span>Install app</span></button>}
            <button className="mode-toggle" onClick={() => setPaletteOpen(true)} aria-label="Search everything" title="Search everything (⌘K)"><Icon name="search" size={16}/></button>
            <button className="mode-toggle" onClick={toggleColorMode} aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'} title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}>{isLight ? <Moon size={16}/> : <Sun size={16}/>}</button>
            <div className="theme-menu-wrap">
              <button className="theme-trigger" aria-expanded={themeOpen} aria-label="Choose appearance theme" onClick={() => setThemeOpen((value) => !value)}><span className="theme-trigger-dot" style={{background:themes.find((entry)=>entry.id===theme)?.colors[1]}}/><span>Theme</span><ChevronDown size={14}/></button>
              {themeOpen && <div className="theme-popover" role="dialog" aria-label="Appearance themes"><strong>Theme</strong>{themes.map((option)=><button key={option.id} className={`theme-option${theme===option.id?' is-selected':''}`} aria-pressed={theme===option.id} onClick={()=>{updatePreferences({theme:option.id});setThemeOpen(false);}}><span className="theme-swatch" style={{'--swatch-dark':option.colors[0],'--swatch-accent':option.colors[1]}}/><span>{option.name}</span>{theme===option.id&&<Icon name="check" size={15}/>}</button>)}<strong className="fx-heading">Filter</strong><div className="fx-grid">{filters.map((option)=><button key={option.id} className={`fx-chip${fx===option.id?' is-selected':''}`} aria-pressed={fx===option.id} onClick={()=>updatePreferences({fx:option.id})}>{option.name}</button>)}</div></div>}
            </div>
            <div className="user-menu-wrap">
              <button className="top-avatar" aria-expanded={userMenu} aria-label="Account menu" onClick={() => setUserMenu((value) => !value)}>{(profile?.name || 'M').slice(0, 1).toUpperCase()}</button>
              {userMenu && <div className="user-popover" role="menu">
                <div className="user-popover-head"><strong>{profile?.name || 'My learning plan'}</strong><small>Local profile</small></div>
                <button role="menuitem" onClick={() => { setProfileMode('rename'); setProfileDraft(profile.name); setProfileOpen(true); setUserMenu(false); }}><Icon name="user" size={15}/> Edit profile</button>
                <a role="menuitem" href="/senior-backend-interview-preparation.pdf" target="_blank" rel="noreferrer" onClick={() => setUserMenu(false)}><BookOpen size={15}/> Open guide PDF</a>
                {bio.supported && <button role="menuitem" onClick={async () => { setUserMenu(false); try { if (bio.enabled) disableBiometric(); else await enableBiometric(); } catch { /* cancelled */ } }}><LockKeyhole size={15}/> {bio.enabled ? 'Turn off biometric unlock' : 'Turn on biometric unlock'}</button>}
                <button role="menuitem" onClick={() => { setUserMenu(false); onLogout(); }}><LogOut size={15}/> Sign out</button>
              </div>}
            </div>
          </div>
        </header>

        <motion.div className="route-transition" key={activeSectionId || activeView} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.2,ease:"easeOut"}}><Suspense fallback={<div className="page-content">Loading…</div>}>{activeSection ? <SectionView
          section={activeSection}
          catalog={catalog}
          completed={completed}
          onToggle={toggleItem}
          itemData={profile?.itemData || {}}
          onUpdateItem={updateItemData}
          onOpenPrerequisite={openTopic}
          expandedTopicId={expandedTopicId}
          setExpandedTopicId={setExpandedTopicId}
          search={search}
          setSearch={setSearch}
          filter={filter}
          setFilter={setFilter}
          searchRef={searchRef}
          onBack={openOverview}
        /> : activeView === 'home' ? <HomeView name={profile?.name === 'My learning plan' ? '' : profile?.name} catalog={catalog} completed={completed} itemData={profile?.itemData || {}} sessions={profile?.sessions || []} activeSession={profile?.activeSession} clock={clock} settings={planSettings} todos={profile?.todos || []} events={profile?.events || []} reviewCount={reviewItems.length} onToggle={toggleItem} onSettings={updatePlan} onTodos={(todos) => updateProfileData('todos',todos)} onEvents={(events) => updateProfileData('events',events)} onOpenView={openFeature} onStartSession={startSession} onFinishSession={finishSession}/>
        : activeView === 'daily' ? <DailyPlanView catalog={catalog} completed={completed} itemData={profile?.itemData || {}} sessions={profile?.sessions || []} activeSession={profile?.activeSession} clock={clock} reminder={{ enabled: !!profile?.preferences?.reminderEnabled, time: profile?.preferences?.reminderTime || '19:00', message: reminderMessage, onToggle: () => setDailyReminder(!profile?.preferences?.reminderEnabled), onTime: (time) => updatePreferences({ reminderTime: time }) }} settings={planSettings} onSettings={updatePlan} onToggle={toggleItem} onOpenTopic={openTopic} onOpenView={openFeature} onStartSession={startSession} onFinishSession={finishSession}/>
        : activeView === 'roadmap' ? <RoadmapView catalog={catalog} completed={completed} itemData={profile?.itemData || {}} now={clock} onOpenTopic={openTopic} />
        : activeView === 'practice' ? <PracticeView todayIds={todayIds} catalog={catalog} itemData={profile?.itemData || {}} completed={completed} onSaveAnswer={savePracticeAnswer} />
        : activeView === 'coding' ? <CodingPracticeView catalog={catalog} itemData={profile?.itemData || {}} onSaveCoding={saveCodingWork} />
        : activeView === 'mock' ? <MockInterviewView catalog={catalog} interview={profile?.activeInterview} history={profile?.mockHistory || []} now={clock} onStart={startInterview} onUpdate={updateInterview} onFinish={finishInterview} />
        : activeView === 'flashcards' ? <FlashcardsView onOpenView={openFeature} catalog={catalog} itemData={profile?.itemData || {}} notes={profile?.notes || []} schedule={profile?.flashcardState || {}} onSchedule={(schedule) => updateProfileData('flashcardState',schedule)} customCards={profile?.flashcards || []} onCustomCards={(cards) => updateProfileData('flashcards',cards)} />
        : activeView === 'notes' ? <NotesView topicNotes={topicNotes} onOpenTopic={openTopic} notes={profile?.notes || []} onChange={(notes) => updateProfileData('notes',notes)} />
        : activeView === 'calendar' ? <CalendarView studyDays={studyDays} onOpenTimetable={() => openFeature('daily')} events={profile?.events || []} onChange={(events) => updateProfileData('events',events)} />
        : activeView === 'dbcheck' ? <DatabaseCheckView />
        : activeView === 'hldboard' ? <HLDWhiteboard theme={isLight ? 'light' : 'dark'} boards={profile?.designBoards || []} onChange={(boards) => updateProfileData('designBoards',boards)} />
        : activeView === 'lld' ? <LLDStudio drafts={profile?.lldDrafts || {}} onChange={(drafts) => updateProfileData('lldDrafts',drafts)} />
        : activeView === 'insights' ? <InsightsView onOpenView={openFeature} catalog={catalog} itemData={profile?.itemData || {}} completed={completed} sessions={profile?.sessions || []} mockHistory={profile?.mockHistory || []} reviewItems={reviewItems} personalNotes={profile?.notes || []} />
        : activeView === 'backup' ? <BackupView profile={profile} onImport={importProfile} /> : <Dashboard
          catalog={catalog}
          stats={allStats}
          completedSections={completedSections}
          activeTopics={activeTopics}
          nextItem={nextItem}
          onOpen={openSection}
          onContinue={startNext}
          completed={completed}
        />}</Suspense></motion.div>
        {activeView === 'backup' && <CloudSyncPanel sync={sync}/>}
      </main>

      <nav className="tabbar" aria-label="Main">
        {tabBar.map(([view, label, Mark]) => <button key={view} type="button" className={!activeSectionId && activeView === view ? 'is-active' : ''} onClick={() => { setNavOpen(false); openFeature(view); }}><Mark size={20}/><span>{label}</span></button>)}
        <button type="button" aria-expanded={navOpen} aria-controls="app-sidebar" onClick={() => setNavOpen((value) => !value)}><Menu size={20}/><span>More</span></button>
      </nav>

      {profileOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileOpen(false); }}>
        <section className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
          <button className="modal-close" onClick={() => setProfileOpen(false)} aria-label="Close"><Icon name="close"/></button>
          <span className="modal-icon"><Icon name="user" size={22}/></span>
          <h2 id="profile-title">{profileMode === 'create' ? 'Create learner profile' : 'Rename learner profile'}</h2>
          <p>Progress stays available locally. Connect Supabase from Backup & sync to use the same learner data on other devices.</p>
          <label htmlFor="profile-name">Learner name</label>
          <input id="profile-name" autoFocus value={profileDraft} onChange={(event) => setProfileDraft(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && (profileMode === 'create' ? createProfile() : saveProfileName())} placeholder="e.g. Alex" />
          <button className="primary-button modal-submit" onClick={profileMode === 'create' ? createProfile : saveProfileName}>
            Save profile
          </button>
          <button className="text-button" onClick={() => { setProfileDraft(''); setProfileOpen(false); }}>Cancel</button>
        </section>
      </div>}
      {paletteOpen && <CommandPalette catalog={catalog} onClose={() => setPaletteOpen(false)} onPick={(entry) => { setPaletteOpen(false); openTopic(entry.sectionId, entry.topicId); }}/>}
    </div>
  );
}

export default App;
