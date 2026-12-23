import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase.js';
import { syncOnce } from './engine.js';

const TABLE = 'learner_backups';

function supabaseCloud(userId) {
  const row = (columns) => supabase.from(TABLE).select(columns).eq('user_id', userId).maybeSingle();
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    async stamp() { return must(await row('updated_at'))?.updated_at ?? null; },
    async read() {
      const data = must(await row('payload,updated_at'));
      return data?.payload ? { payload: data.payload, stamp: data.updated_at } : null;
    },
    async write(payload, expected) {
      const values = { payload, updated_at: new Date().toISOString() };
      if (!expected) {
        const { data, error } = await supabase.from(TABLE).insert({ user_id: userId, ...values }).select('updated_at');
        if (error?.code === '23505') return null; // another device created it first
        if (error) throw new Error(error.message);
        return data[0]?.updated_at ?? null;
      }
      // Only overwrite the version we merged with.
      const data = must(await supabase.from(TABLE).update(values).eq('user_id', userId).eq('updated_at', expected).select('updated_at'));
      return data[0]?.updated_at ?? null;
    },
  };
}

function deviceMemory(userId) {
  const key = `backend-atlas.synced.${userId}`;
  const keep = (name, value) => { try { localStorage.setItem(name, value); } catch { /* Storage full: sync still works, only less precisely. */ } };
  let held = null;
  return {
    load() {
      if (held) return held;
      let base;
      try { base = JSON.parse(localStorage.getItem(`${key}.base`)) || undefined; } catch { base = undefined; }
      return { base, stamp: localStorage.getItem(`${key}.stamp`) };
    },
    // When the previous version of the app last synced this device.
    lastSynced() { return localStorage.getItem(`${key}.time`); },
    save(base, stamp) {
      held = { base, stamp };
      localStorage.removeItem(`${key}.base`);
      keep(`${key}.base`, JSON.stringify(base));
      keep(`${key}.stamp`, stamp);
    },
    backup(data) { keep('backend-atlas.before-sync', JSON.stringify(data)); },
  };
}

// Keeps this device and the cloud in step: after changes, on return to the app, and every 30 seconds.
export function useCloudSync(store, setStore) {
  const [user, setUser] = useState(null);
  const [state, setState] = useState({ status: 'off', message: '', at: null });
  const latest = useRef(store);
  latest.current = store;
  const runner = useRef(null);

  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) { runner.current = null; setState({ status: 'off', message: '', at: null }); return undefined; }
    const cloud = supabaseCloud(user.id);
    const memory = deviceMemory(user.id);
    let busy = false, again = false, stopped = false;
    const run = async () => {
      if (stopped) return;
      if (busy) { again = true; return; }
      if (!navigator.onLine) { setState((old) => ({ ...old, status: 'offline', message: 'You’re offline. Changes are saved on this device and will sync later.' })); return; }
      busy = true;
      setState((old) => old.status === 'synced' ? old : { ...old, status: 'syncing', message: 'Syncing…' });
      try {
        await syncOnce({ cloud, memory, getLocal: () => latest.current, applyLocal: (update) => { if (!stopped) setStore(update); } });
        if (!stopped) setState({ status: 'synced', message: 'This device and the cloud match.', at: Date.now() });
      } catch (error) {
        if (!stopped) setState((old) => ({ ...old, status: 'error', message: `Sync failed: ${error.message}` }));
      }
      busy = false;
      if (again) { again = false; run(); }
    };
    runner.current = run;
    run();
    const timer = window.setInterval(run, 30000);
    window.addEventListener('online', run);
    window.addEventListener('offline', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('online', run);
      window.removeEventListener('offline', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [user?.id, setStore]);

  useEffect(() => {
    const timer = window.setTimeout(() => runner.current?.(), 1500);
    return () => window.clearTimeout(timer);
  }, [store]);

  const syncNow = useCallback(() => runner.current?.(), []);
  return { ...state, email: user?.email || '', syncNow };
}
