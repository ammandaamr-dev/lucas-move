import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, callGenerator } from './supabase.js';
import { localNow } from '@shared/dates.js';

// Leitura: tudo do usuário é carregado e guardado no aparelho para abrir offline.
// Escrita: cada registro ganha um id gerado no aparelho (client_id = id) e entra numa fila.
// A fila envia com upsert por (user_id, client_id), então reenviar nunca duplica.

const TABLES = { lm_sessions: 'sessions', lm_set_logs: 'sets', lm_runs: 'runs', lm_challenge_entries: 'entries' };
const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const safeGet = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* armazenamento indisponível */ } };
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
}));

const EMPTY = { profile: null, plans: [], sessions: [], sets: [], runs: [], challenges: [], entries: [], schedRuns: [] };

export function StoreProvider({ user, children }) {
  const cacheKey = `lm-cache-${user.id}`;
  const queueKey = `lm-queue-${user.id}`;
  const [data, setData] = useState(() => safeGet(cacheKey, null) || EMPTY);
  const [loaded, setLoaded] = useState(() => !!safeGet(cacheKey, null));
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [queue, setQueue] = useState(() => safeGet(queueKey, []));
  const [syncError, setSyncError] = useState(null);
  const [status, setStatus] = useState(null);
  const [lastSync, setLastSync] = useState(null);
  const flushing = useRef(false);

  const persist = useCallback((next) => { safeSet(cacheKey, next); return next; }, [cacheKey]);

  const loadAll = useCallback(async () => {
    const q = (t) => supabase.from(t).select('*').eq('user_id', user.id);
    const [profile, plans, sessions, sets, runs, challenges, entries, schedRuns] = await Promise.all([
      supabase.from('lm_profiles').select('*').eq('user_id', user.id).maybeSingle(),
      q('lm_weekly_plans').neq('status', 'superseded').order('week_start', { ascending: false }),
      q('lm_sessions').order('date'),
      q('lm_set_logs').order('logged_at'),
      q('lm_runs').order('date'),
      q('lm_challenges').order('week_start', { ascending: false }),
      q('lm_challenge_entries').order('date'),
      q('lm_scheduler_runs').order('started_at', { ascending: false }).limit(20),
    ]);
    const firstErr = [profile, plans, sessions, sets, runs, challenges, entries, schedRuns].find((r) => r.error);
    if (firstErr) throw firstErr.error;
    // registros ainda na fila continuam visíveis
    const pending = safeGet(queueKey, []);
    const merge = (rows, table) => {
      const mine = pending.filter((o) => o.table === table);
      let out = rows.slice();
      for (const o of mine) {
        out = out.filter((r) => r.id !== o.row.id);
        if (o.op === 'upsert') out.push(o.row);
      }
      return out;
    };
    const next = {
      profile: profile.data,
      plans: plans.data,
      sessions: merge(sessions.data, 'lm_sessions'),
      sets: merge(sets.data, 'lm_set_logs'),
      runs: merge(runs.data, 'lm_runs'),
      challenges: challenges.data,
      entries: merge(entries.data, 'lm_challenge_entries'),
      schedRuns: schedRuns.data,
    };
    setData(persist(next));
    setLoaded(true);
    setLastSync(new Date());
    return next;
  }, [user.id, persist, queueKey]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      let q = safeGet(queueKey, []);
      while (q.length) {
        const op = q[0];
        let res;
        if (op.op === 'upsert') res = await supabase.from(op.table).upsert(op.row, { onConflict: 'user_id,client_id' });
        else res = await supabase.from(op.table).delete().eq('id', op.row.id);
        if (res.error) {
          const msg = res.error.message || '';
          const network = !navigator.onLine || /fetch|network|Failed/i.test(msg);
          if (network) break; // tenta de novo quando a conexão voltar
          setSyncError(`Um registro foi recusado pelo servidor: ${msg}`);
        }
        q = q.slice(1);
        safeSet(queueKey, q);
        setQueue(q);
      }
    } finally {
      flushing.current = false;
    }
  }, [queueKey]);

  // grava localmente e enfileira
  const write = useCallback((table, row, op = 'upsert') => {
    const key = TABLES[table];
    const full = op === 'upsert' ? { user_id: user.id, client_id: row.id, ...row } : row;
    setData((d) => {
      const list = d[key].filter((r) => r.id !== full.id);
      return persist({ ...d, [key]: op === 'upsert' ? [...list, full] : list });
    });
    const q = [...safeGet(queueKey, []), { table, op, row: full }];
    safeSet(queueKey, q);
    setQueue(q);
    flush();
    return full;
  }, [user.id, queueKey, persist, flush]);

  const saveProfile = useCallback(async (patch) => {
    const row = { ...(data.profile || {}), ...patch, user_id: user.id };
    delete row.created_at; delete row.updated_at;
    const { data: saved, error } = await supabase.from('lm_profiles').upsert(row, { onConflict: 'user_id' }).select().single();
    if (error) throw new Error(error.message);
    setData((d) => persist({ ...d, profile: saved }));
    return saved;
  }, [data.profile, user.id, persist]);

  const refreshStatus = useCallback(async () => {
    try { setStatus(await callGenerator('status')); } catch (e) { setStatus({ error: e.message }); }
  }, []);

  useEffect(() => {
    const on = () => { setOnline(true); flush().then(loadAll).catch(() => {}); };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    const vis = () => { if (document.visibilityState === 'visible' && navigator.onLine) loadAll().catch(() => {}); };
    document.addEventListener('visibilitychange', vis);
    flush().then(loadAll).catch(() => setLoaded(true));
    refreshStatus();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); document.removeEventListener('visibilitychange', vis); };
  }, [flush, loadAll, refreshStatus]);

  const derived = useMemo(() => {
    const tz = data.profile?.timezone || 'America/Sao_Paulo';
    const now = localNow(tz);
    const current = data.plans.find((p) => p.week_start === now.weekStart && p.status === 'active') || null;
    const latest = data.plans[0] || null;
    return { tz, now, current, latest };
  }, [data.profile, data.plans]);

  const value = {
    user, ...data, ...derived, loaded, online, queue, syncError, setSyncError, status, lastSync,
    loadAll, write, saveProfile, refreshStatus, flush,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
