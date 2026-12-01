import { estimate1RM, BY_SLUG } from '@shared/catalog.js';
import { addDays, weekStartOf, periodStats } from '@shared/dates.js';

// Só registros reais: nada aqui é estimado além do 1RM, que aparece identificado como estimativa.

export function sessionDate(sessions) {
  const m = {};
  for (const s of sessions) m[s.id] = s.date;
  return m;
}

export function activities({ sessions, runs, entries }) {
  const out = [];
  for (const s of sessions) if (s.kind === 'strength') out.push({ date: s.date, kind: 'strength', completed: s.status === 'completed', ref: s });
  for (const r of runs) out.push({ date: r.date, kind: 'run', completed: !!r.completed, ref: r });
  const absDays = new Set(entries.filter((e) => (e.reps || 0) + (e.seconds || 0) > 0).map((e) => e.date));
  for (const d of absDays) out.push({ date: d, kind: 'abs', completed: true });
  return out;
}

export function records(sets, sessions) {
  const dates = sessionDate(sessions);
  const out = {};
  for (const s of sets) {
    if (!s.completed || !s.load_kg || !s.reps) continue;
    const r = (out[s.exercise_slug] ||= { slug: s.exercise_slug, name: BY_SLUG[s.exercise_slug]?.name || s.exercise_slug, maxLoad: 0, maxLoadReps: 0, maxLoadDate: null, e1rm: null, e1rmDate: null });
    const load = Number(s.load_kg);
    if (load > r.maxLoad || (load === r.maxLoad && s.reps > r.maxLoadReps)) { r.maxLoad = load; r.maxLoadReps = s.reps; r.maxLoadDate = dates[s.session_id]; }
    const e = estimate1RM(load, s.reps);
    if (e && (!r.e1rm || e > r.e1rm)) { r.e1rm = e; r.e1rmDate = dates[s.session_id]; }
  }
  return Object.values(out).sort((a, b) => b.maxLoad - a.maxLoad);
}

export function loadSeries(sets, sessions, slug) {
  const dates = sessionDate(sessions);
  const byDate = {};
  for (const s of sets) {
    if (s.exercise_slug !== slug || !s.completed || !s.load_kg) continue;
    const d = dates[s.session_id];
    if (!d) continue;
    const cur = (byDate[d] ||= { date: d, load: 0, e1rm: null });
    cur.load = Math.max(cur.load, Number(s.load_kg));
    const e = estimate1RM(Number(s.load_kg), s.reps);
    if (e) cur.e1rm = Math.max(cur.e1rm || 0, e);
  }
  return Object.values(byDate).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function weeklySeries(data, endDate, weeks = 8) {
  const dates = sessionDate(data.sessions);
  const acts = activities(data);
  const end = weekStartOf(endDate);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(end, -7 * i);
    const we = addDays(ws, 6);
    const volume = data.sets.filter((s) => s.completed && s.load_kg && s.reps && dates[s.session_id] >= ws && dates[s.session_id] <= we)
      .reduce((a, s) => a + Number(s.load_kg) * s.reps, 0);
    const km = data.runs.filter((r) => r.completed && r.date >= ws && r.date <= we).reduce((a, r) => a + Number(r.distance_km || 0), 0);
    const min = data.runs.filter((r) => r.completed && r.date >= ws && r.date <= we).reduce((a, r) => a + Number(r.duration_min || 0), 0);
    const st = periodStats(acts, ws, we);
    out.push({ week: ws, volume: Math.round(volume), km: Math.round(km * 10) / 10, min: Math.round(min), activeDays: st.activeDays, sessions: st.sessions });
  }
  return out;
}

export function weekProgress(data, weekStart) {
  const we = addDays(weekStart, 6);
  const abs = data.challenges.find((c) => c.week_start === weekStart && c.kind === 'abs') || null;
  const run = data.challenges.find((c) => c.week_start === weekStart && c.kind === 'run') || null;
  const absEntries = abs ? data.entries.filter((e) => e.challenge_id === abs.id) : [];
  const runs = data.runs.filter((r) => r.completed && r.date >= weekStart && r.date <= we);
  return {
    abs, run, absEntries,
    absReps: absEntries.reduce((a, e) => a + (e.reps || 0), 0),
    absSeconds: absEntries.reduce((a, e) => a + (e.seconds || 0), 0),
    runKm: Math.round(runs.reduce((a, r) => a + Number(r.distance_km || 0), 0) * 10) / 10,
    runMin: Math.round(runs.reduce((a, r) => a + Number(r.duration_min || 0), 0)),
  };
}
