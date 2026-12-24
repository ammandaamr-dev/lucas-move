// Motor determinístico do LUCAS MOVE: análise da semana, limites de progressão,
// gerador por regras (usado sem IA e como base para a IA) e validação antes de publicar.
// Código puro: roda no Deno (Edge Function), no navegador e nos testes em Node.

import { BY_SLUG, EXERCISES, LEG_GROUPS, hasEquipment } from './catalog.js';
import { addDays } from './dates.js';

export const RUN_TYPES = ['leve', 'intervalos', 'resistencia', 'caminhada'];
export const FOCUS = ['legs', 'upper', 'push', 'pull', 'upper_a', 'upper_b'];
const round05 = (x) => Math.floor(x * 2) / 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const parseRange = (r) => {
  const m = String(r || '').match(/(\d+)\s*(?:-|a|–)\s*(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  const n = Number(String(r || '').match(/\d+/)?.[0]);
  return Number.isFinite(n) ? [n, n] : [null, null];
};
export { parseRange };

// Texto curto das séries: "4×8 a 12", "2×15 aquecimento + 4×8 a 12", "6×1 min", "Pirâmide 12-10-8-6"
export function doseText(ex) {
  if (Array.isArray(ex.pyramid) && ex.pyramid.length) return `Pirâmide ${ex.pyramid.join('-')}`;
  if (ex.unit === 'seconds') {
    const s = Number(ex.reps);
    return `${ex.sets}×${s % 60 === 0 ? `${s / 60} min` : `${s} s`}`;
  }
  if (ex.warmup_sets) return `${ex.warmup_sets}×${ex.warmup_reps} aquecimento + ${ex.sets - ex.warmup_sets}×${ex.reps}`;
  return `${ex.sets}×${ex.reps}`;
}

// ------------------------------------------------------------------ análise da semana anterior
/**
 * input: { profile, prevPlan, sets, runs, sessions, absChallenge, absEntries, runChallenge, recentPlans }
 * - sets: [{exercise_slug, load_kg, reps, rir, completed, session_id}]
 * - sessions: [{id, kind, status, pain_flag}]
 * - runs: [{distance_km, duration_min, effort, completed}]
 * - absEntries: [{reps, seconds}]
 * - recentPlans: [{week_start, is_recovery_week}] em ordem decrescente (sem a semana nova)
 */
export function analyzeWeek(input) {
  const { profile = {}, prevPlan = null, sets = [], runs = [], sessions = [], absChallenge = null, absEntries = [], recentPlans = [] } = input;
  const prescribed = {};
  for (const d of prevPlan?.days || []) {
    for (const ex of d.strength?.exercises || []) prescribed[ex.slug] = ex;
  }

  const lifts = {};
  for (const s of sets) {
    if (s.load_kg == null || s.reps == null) continue;
    const l = (lifts[s.exercise_slug] ||= { lastLoad: 0, sets: 0, completedSets: 0, minRir: null, hitTop: true, source: 'registro' });
    l.sets += 1;
    if (s.completed) l.completedSets += 1;
    if (Number(s.load_kg) > l.lastLoad) l.lastLoad = Number(s.load_kg);
    if (s.rir != null) l.minRir = l.minRir == null ? s.rir : Math.min(l.minRir, s.rir);
    // pirâmide: a meta é a série de menos repetições (a mais pesada)
    const pres = prescribed[s.exercise_slug];
    const top = Array.isArray(pres?.pyramid) && pres.pyramid.length ? Math.min(...pres.pyramid) : parseRange(pres?.reps)[1];
    if (top == null || s.reps < top) l.hitTop = false;
  }
  for (const [slug, l] of Object.entries(lifts)) {
    const plannedSets = prescribed[slug]?.sets || l.sets;
    l.allCompleted = l.completedSets >= plannedSets && l.completedSets === l.sets;
  }

  const strengthPlanned = (prevPlan?.days || []).filter((d) => d.strength).length;
  const strengthDone = sessions.filter((s) => s.kind === 'strength' && s.status === 'completed').length;
  const painFlags = sessions.filter((s) => s.pain_flag).length;

  const runsDone = runs.filter((r) => r.completed);
  const totalKm = runsDone.reduce((a, r) => a + Number(r.distance_km || 0), 0);
  const totalMin = runsDone.reduce((a, r) => a + Number(r.duration_min || 0), 0);
  const efforts = runsDone.map((r) => r.effort).filter((x) => x != null);
  const avgEffort = efforts.length ? efforts.reduce((a, b) => a + b, 0) / efforts.length : null;
  const runPlannedMin = (prevPlan?.days || []).reduce((a, d) => a + (d.run?.duration_min || 0), 0);

  const absReps = absEntries.reduce((a, e) => a + Number(e.reps || 0), 0);
  const absSeconds = absEntries.reduce((a, e) => a + Number(e.seconds || 0), 0);

  const minRirs = Object.values(lifts).map((l) => l.minRir).filter((x) => x != null);
  const fatigueReasons = [];
  if (painFlags > 0) fatigueReasons.push(`dor relatada em ${painFlags} sessão(ões)`);
  if (minRirs.length && minRirs.filter((r) => r === 0).length >= 2) fatigueReasons.push('várias séries até a falha (RIR 0)');
  if (avgEffort != null && avgEffort >= 8.5) fatigueReasons.push('esforço médio de corrida muito alto');
  if (strengthPlanned && strengthDone / strengthPlanned < 0.5) fatigueReasons.push('menos da metade dos treinos concluídos');

  let progressWeeks = 0;
  for (const p of recentPlans) { if (p.is_recovery_week) break; progressWeeks += 1; }

  const hasData = sets.length > 0 || runsDone.length > 0 || absEntries.length > 0;
  const fatigue = fatigueReasons.length > 0;
  const recommendRecovery = (painFlags > 0 && fatigueReasons.length >= 2) || progressWeeks >= 5;

  // cargas informadas no perfil servem de referência inicial, sem aumento automático
  for (const cl of profile.current_lifts || []) {
    if (!cl?.slug || !BY_SLUG[cl.slug] || lifts[cl.slug] || !cl.load_kg) continue;
    lifts[cl.slug] = { lastLoad: Number(cl.load_kg), sets: 0, completedSets: 0, minRir: null, hitTop: false, allCompleted: false, source: 'perfil', reps: cl.reps };
  }

  return {
    hasData,
    lifts,
    strength: { planned: strengthPlanned, completed: strengthDone },
    runs: { sessions: runsDone.length, totalKm: Math.round(totalKm * 10) / 10, totalMin: Math.round(totalMin), avgEffort, plannedMin: runPlannedMin },
    abs: { reps: absReps, seconds: absSeconds, targetReps: absChallenge?.target_reps ?? null, targetSeconds: absChallenge?.target_seconds ?? null },
    painFlags,
    fatigue,
    fatigueReasons,
    progressWeeks,
    recommendRecovery,
  };
}

// ------------------------------------------------------------------ limites determinísticos
export function allowedLoads(analysis, { recovery = false } = {}) {
  const out = {};
  for (const [slug, l] of Object.entries(analysis.lifts || {})) {
    if (!l.lastLoad) continue;
    const ex = BY_SLUG[slug];
    let max = l.lastLoad;
    let basis = 'manter';
    if (recovery) {
      max = round05(l.lastLoad * 0.9); basis = 'recuperacao';
    } else if (!analysis.fatigue && l.source === 'registro' && l.allCompleted && l.hitTop && (l.minRir ?? 0) >= 2) {
      const step = ex?.region === 'legs' ? (l.lastLoad >= 60 ? 5 : 2.5) : (l.lastLoad >= 30 ? 2.5 : 1);
      const inc = Math.max(0.5, round05(Math.min(step, l.lastLoad * 0.05)));
      max = l.lastLoad + inc; basis = 'progredir';
    }
    out[slug] = { max, last: l.lastLoad, basis };
  }
  return out;
}

const BASE_RUN_MIN = { nunca: 60, iniciante: 75, regular: 120, experiente: 160 };
export function runLimits(analysis, profile, { recovery = false } = {}) {
  const r = analysis.runs || {};
  const baseline = profile.weekly_run_minutes || (profile.weekly_km ? Math.round(profile.weekly_km * 7) : null) || BASE_RUN_MIN[profile.run_history] || 60;
  let ref = baseline;
  if (r.sessions > 0) ref = Math.max(r.totalMin, Math.round((r.plannedMin || baseline) * 0.8));
  let factor = 1.1;
  if (analysis.fatigue) factor = 0.9;
  if (recovery) factor = 0.75;
  const maxMinutes = Math.max(30, Math.round(ref * factor));
  // km só quando há dado real de distância
  const kmRef = r.totalKm > 0 ? r.totalKm : (profile.weekly_km > 0 ? Number(profile.weekly_km) : null);
  const maxKm = kmRef ? Math.round(kmRef * factor * 10) / 10 : null;
  const pace = r.totalKm > 0 && r.totalMin > 0 ? r.totalMin / r.totalKm
    : (profile.weekly_km > 0 && profile.weekly_run_minutes > 0 ? profile.weekly_run_minutes / profile.weekly_km : null);
  return { maxMinutes, maxKm, pace, basis: r.sessions > 0 ? 'semana anterior' : 'perfil' };
}

export function absLimits(analysis, profile, { recovery = false } = {}) {
  const a = analysis.abs || {};
  const b = profile.abs_baseline || {};
  let maxReps; let maxSeconds; let basis;
  if (a.targetReps != null) {
    const ratioR = a.targetReps ? a.reps / a.targetReps : 0;
    const ratioS = a.targetSeconds ? a.seconds / a.targetSeconds : 0;
    const grow = (ratio, target, done) => (ratio >= 1 ? Math.round(target * 1.15) : ratio >= 0.7 ? target : Math.max(Math.round(done * 1.1), Math.round(target * 0.8)));
    maxReps = grow(ratioR, a.targetReps, a.reps);
    maxSeconds = grow(ratioS, a.targetSeconds || 0, a.seconds);
    basis = 'semana anterior';
  } else if (b.crunch_reps || b.plank_seconds) {
    maxReps = Math.round((b.crunch_reps || 15) * 6);
    maxSeconds = Math.round((b.plank_seconds || 30) * 6);
    basis = 'avaliação inicial';
  } else {
    maxReps = 120; maxSeconds = 180; basis = 'meta inicial conservadora';
  }
  if (analysis.fatigue || analysis.painFlags) { maxReps = Math.round(maxReps * 0.85); maxSeconds = Math.round(maxSeconds * 0.85); }
  if (recovery) { maxReps = Math.round(maxReps * 0.7); maxSeconds = Math.round(maxSeconds * 0.7); }
  return { maxReps: clamp(maxReps, 40, 1200), maxSeconds: clamp(maxSeconds, 60, 2400), basis };
}

export function buildContext(profile, analysis, weekStart, { recovery } = {}) {
  const rec = recovery ?? analysis.recommendRecovery;
  return {
    profile,
    weekStart,
    recovery: !!rec,
    allowed: allowedLoads(analysis, { recovery: rec }),
    run: runLimits(analysis, profile, { recovery: rec }),
    abs: absLimits(analysis, profile, { recovery: rec }),
  };
}

// ------------------------------------------------------------------ gerador por regras
const PREFS = {
  legs: {
    main: ['agachamento-livre', 'leg-press', 'agachamento-goblet', 'passada'],
    hinge: [['terra-romeno', 'levantamento-terra', 'stiff-unilateral'], ['terra-romeno', 'stiff-unilateral']],
    unilateral: ['afundo-bulgaro', 'passada'],
    glute: ['hip-thrust', 'ponte-gluteo'],
    ham: ['mesa-flexora', 'flexora-elastico', 'stiff-unilateral'],
    calf: ['panturrilha-em-pe', 'panturrilha-sentado'],
    quadIso: ['cadeira-extensora'],
  },
  push: { main: ['supino-reto', 'supino-halteres', 'flexao'], second: ['desenvolvimento-halteres', 'desenvolvimento-barra', 'flexao-pike'], acc: [['supino-inclinado', 'elevacao-lateral', 'triceps-polia'], ['elevacao-lateral', 'triceps-frances', 'mergulho-banco']] },
  pull: { main: ['barra-fixa', 'puxada-frente', 'remada-elastico', 'remada-invertida'], second: ['remada-curvada', 'remada-unilateral', 'remada-polia', 'remada-elastico', 'remada-anilha', 'remada-invertida', 'superman'], acc: [['face-pull', 'rosca-direta', 'remada-unilateral'], ['crucifixo-inverso', 'rosca-martelo', 'remada-polia']] },
  upper_a: { main: ['supino-reto', 'supino-halteres', 'flexao'], second: ['remada-curvada', 'remada-unilateral', 'remada-polia', 'remada-elastico', 'remada-anilha', 'remada-invertida', 'superman'], acc: [['desenvolvimento-halteres', 'elevacao-lateral', 'triceps-polia'], ['flexao-pike', 'face-pull', 'triceps-frances']] },
  upper_b: { main: ['desenvolvimento-barra', 'desenvolvimento-halteres', 'flexao-pike'], second: ['barra-fixa', 'puxada-frente', 'remada-elastico', 'remada-invertida', 'remada-anilha', 'superman'], acc: [['supino-inclinado', 'remada-unilateral', 'rosca-direta'], ['supino-halteres', 'crucifixo-inverso', 'rosca-martelo']] },
  upper: { main: ['supino-reto', 'supino-halteres', 'flexao'], second: ['remada-curvada', 'remada-unilateral', 'barra-fixa', 'remada-elastico', 'remada-anilha', 'remada-invertida', 'superman'], acc: [['desenvolvimento-halteres', 'puxada-frente', 'elevacao-lateral', 'rosca-direta', 'triceps-polia'], ['flexao-pike', 'remada-polia', 'face-pull', 'rosca-martelo', 'triceps-frances']] },
};
const TITLES = { legs: 'Pernas — força', upper: 'Superiores completo', push: 'Empurrar — peito, ombros, tríceps', pull: 'Puxar — costas e bíceps', upper_a: 'Superiores A — supino e remada', upper_b: 'Superiores B — desenvolvimento e puxada' };
const WARMUP = {
  legs: ['5 min de bike ou caminhada leve', 'Mobilidade de quadril e tornozelo (2 min)', '2–3 séries de aproximação no primeiro exercício'],
  upper: ['5 min de remo ou polichinelos leves', 'Rotação de ombros com elástico ou bastão', '2–3 séries de aproximação no primeiro exercício'],
};

export function weekIndex(weekStart) {
  return Math.floor(Date.UTC(...weekStart.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0))) / (7 * 86400000));
}

function pick(list, equipment, used) {
  return list.find((s) => BY_SLUG[s] && hasEquipment(BY_SLUG[s], equipment) && !used.has(s)) || null;
}

// Esquemas de repetições: séries de 10 ou pirâmide.
// Pirâmide crescente: carga sobe e repetições descem a cada série (12-10-8-6).
// Pirâmide crescente-decrescente: sobe até a série mais pesada e volta (12-10-8-10-12).
export const PYRAMIDS = { crescente: [12, 10, 8, 6], 'crescente-decrescente': [12, 10, 8, 10, 12] };
function dosage(ex, role, exp, recovery, wIdx = 0) {
  let sets; let reps; let rir; let rest; let pyramid = null; let scheme;
  if (role === 'main') {
    // principal: pirâmide, alternando o tipo a cada semana
    scheme = wIdx % 2 ? 'crescente-decrescente' : 'crescente';
    pyramid = [...PYRAMIDS[scheme]];
    rir = 2; rest = 150;
  } else if (ex.compound) {
    scheme = 'series-10'; sets = 4; reps = '10'; rir = 2; rest = 120;
  } else {
    scheme = 'series-10'; sets = 3; reps = '10'; rir = 2; rest = 75;
  }
  if (recovery) {
    if (pyramid) pyramid = pyramid.slice(0, 3);
    else sets = Math.max(2, sets - 1);
    rir += 1;
  }
  if (pyramid) { sets = pyramid.length; reps = `${Math.min(...pyramid)}-${Math.max(...pyramid)}`; }
  return { sets, reps, rir, rest_s: rest, scheme, pyramid };
}

function strengthDay(focus, profile, ctx, wIdx) {
  const eq = profile.equipment || [];
  const exp = profile.experience || 'iniciante';
  const maxEx = clamp(Math.floor((profile.session_minutes || 60) / 9), 3, 7);
  const used = new Set();
  const chosen = [];
  const add = (slug, role) => { if (slug && !used.has(slug)) { used.add(slug); chosen.push({ slug, role }); } };

  if (focus === 'legs') {
    const P = PREFS.legs;
    add(pick(P.main, eq, used), 'main');
    const hingeList = exp === 'avancado' ? P.hinge[wIdx % 2] : P.hinge[1];
    add(pick(hingeList, eq, used) || pick(['terra-romeno', 'levantamento-terra', 'stiff-unilateral'], eq, used), 'second');
    add(pick(P.ham, eq, used), 'acc');
    add(pick(P.calf, eq, used), 'acc');
    const extra = wIdx % 2 ? [P.unilateral, P.glute, P.quadIso] : [P.glute, P.unilateral, P.quadIso];
    for (const l of extra) add(pick(l, eq, used), 'acc');
    // garante os quatro grupos dentro do limite de exercícios
    let list = chosen.slice(0, Math.max(4, maxEx));
    const covered = (arr) => new Set(arr.flatMap((c) => [BY_SLUG[c.slug].group, ...(BY_SLUG[c.slug].leg_muscles || [])]));
    for (const g of LEG_GROUPS) {
      if (!covered(list).has(g)) {
        const cand = chosen.find((c) => !list.includes(c) && (BY_SLUG[c.slug].group === g || (BY_SLUG[c.slug].leg_muscles || []).includes(g)));
        if (cand) list = [...list.slice(0, list.length - 1), cand];
      }
    }
    return finalize(list, 'legs');
  }

  const P = PREFS[focus];
  add(pick(P.main, eq, used), 'main');
  add(pick(P.second, eq, used), 'second');
  for (const s of P.acc[wIdx % 2]) add(pick([s, ...P.acc[(wIdx + 1) % 2]], eq, used), 'acc');
  // poucos equipamentos: completa com exercícios de peso corporal
  const BODY = ['flexao', 'remada-invertida', 'flexao-pike', 'superman', 'mergulho-banco'];
  while (chosen.length < 3 && pick(BODY, eq, used)) add(pick(BODY, eq, used), 'acc');
  return finalize(chosen.slice(0, maxEx), focus);

  function finalize(list, f) {
    return {
      focus: f,
      title: TITLES[f],
      warmup: WARMUP[f === 'legs' ? 'legs' : 'upper'],
      exercises: list.map(({ slug, role }) => {
        const ex = BY_SLUG[slug];
        const d = dosage(ex, role, exp, ctx.recovery, wIdx);
        const allowed = ctx.allowed[slug];
        return {
          slug, ...d,
          load_kg: allowed ? allowed.max : null,
          note: d.pyramid ? `Pirâmide ${d.pyramid.join('-')}: ${d.scheme === 'crescente' ? 'aumente a carga a cada série' : 'aumente a carga até a série de ' + Math.min(...d.pyramid) + ' e depois volte a diminuir'}${allowed ? `; até ${allowed.max} kg na série mais pesada` : ''}.`
            : allowed ? (allowed.basis === 'progredir' ? `Subiu de ${allowed.last} kg: todas as séries completas com RIR ≥ 2.` : allowed.basis === 'recuperacao' ? 'Semana de recuperação: carga reduzida.' : 'Mantenha a carga até completar todas as séries no topo da faixa.')
            : 'Sem histórico: escolha uma carga em que sobrem 2–3 repetições (RIR) e registre.',
        };
      }),
    };
  }
}

function spread(days, n) {
  if (n >= days.length) return [...days];
  if (n <= 0) return [];
  const out = [];
  for (let i = 0; i < n; i++) out.push(days[Math.round((i * (days.length - 1)) / Math.max(1, n - 1))]);
  return [...new Set(out)];
}

export function chooseLegDay(profile) {
  const avail = [...(profile.available_days || [])].sort((a, b) => a - b);
  if (profile.leg_day != null && avail.includes(profile.leg_day)) return profile.leg_day;
  return avail[Math.floor(avail.length / 2)] ?? 2;
}

// No máximo 5 dias de treino e pelo menos 2 de descanso. Com mais dias disponíveis,
// escolhe os 5 (sempre com o dia de pernas) que evitam sequências longas sem descanso.
export const MAX_TRAINING_DAYS = 5;
export function chooseTrainingDays(profile) {
  const avail = [...new Set(profile.available_days || [])].sort((a, b) => a - b);
  const legDay = chooseLegDay(profile);
  if (avail.length <= MAX_TRAINING_DAYS) return avail;
  const others = avail.filter((d) => d !== legDay);
  const streak = (set) => {
    let best = 0;
    for (let start = 0; start < 7; start++) {
      let n = 0;
      while (n < 7 && set.has((start + n) % 7)) n++;
      best = Math.max(best, n);
    }
    return best;
  };
  let best = null;
  const combos = (arr, k, from = 0, acc = []) => {
    if (acc.length === k) {
      const set = new Set([legDay, ...acc]);
      const score = streak(set);
      if (!best || score < best.score) best = { score, days: [...set].sort((a, b) => a - b) };
      return;
    }
    for (let i = from; i < arr.length; i++) combos(arr, k, i + 1, [...acc, arr[i]]);
  };
  combos(others, MAX_TRAINING_DAYS - 1);
  return best.days;
}

export function buildRulePlan(profile, analysis, weekStart, ctx = buildContext(profile, analysis, weekStart)) {
  const legDay = chooseLegDay(profile);
  const wIdx = weekIndex(weekStart);
  // todos os dias de treino têm musculação; os outros são descanso
  const training = chooseTrainingDays(profile);
  const upperDays = training.filter((d) => d !== legDay);
  let foci;
  if (upperDays.length === 1) foci = ['upper'];
  else if (upperDays.length === 2) foci = profile.split_pref === 'push_pull' ? ['push', 'pull'] : profile.split_pref === 'full_upper' ? ['upper', 'upper'] : ['upper_a', 'upper_b'];
  else if (upperDays.length === 3) foci = profile.split_pref === 'upper_ab' ? ['upper_a', 'upper_b', 'upper_a'] : ['push', 'pull', 'upper'];
  else foci = profile.split_pref === 'upper_ab' || profile.split_pref === 'full_upper' ? ['upper_a', 'upper_b', 'upper_a', 'upper_b'] : ['push', 'pull', 'upper_a', 'upper_b'];

  const days = Array.from({ length: 7 }, (_, d) => ({ day: d, date: addDays(weekStart, d), strength: null, run: null, abs: false }));
  days[legDay].strength = strengthDay('legs', profile, ctx, wIdx);
  upperDays.forEach((d, i) => { days[d].strength = strengthDay(foci[i], profile, ctx, wIdx + i); });

  // corrida
  const nRuns = { nunca: 2, iniciante: 2, regular: 3, experiente: 3 }[profile.run_history] || 2;
  let types = profile.run_history === 'nunca' ? ['caminhada', 'caminhada'] : profile.run_history === 'iniciante' ? ['leve', 'resistencia'] : ['leve', 'intervalos', 'resistencia'];
  if (ctx.recovery || analysis.fatigue) types = types.map((t) => (t === 'intervalos' ? 'leve' : t));
  // corrida só em dias de treino (depois da musculação de superiores), nunca no dia de pernas
  const runCandidates = training.filter((d) => d !== legDay);
  const hardOk = (d) => d !== (legDay + 1) % 7 && d !== (legDay + 6) % 7;
  const assigned = [];
  const byPreference = [...types].sort((a, b) => (a === 'leve' || a === 'caminhada' ? 1 : 0) - (b === 'leve' || b === 'caminhada' ? 1 : 0));
  for (const t of byPreference.slice(0, nRuns)) {
    const hard = t === 'intervalos' || t === 'resistencia';
    const free = runCandidates.filter((d) => !assigned.some((a) => a.day === d));
    const ordered = [...free].sort((a, b) => (days[a].strength ? 1 : 0) - (days[b].strength ? 1 : 0));
    const d = ordered.find((x) => !hard || hardOk(x));
    if (d != null) assigned.push({ day: d, type: t });
  }
  const shares = { leve: 0.3, caminhada: 0.5, intervalos: 0.3, resistencia: 0.4 };
  // reduz o número de corridas até cada uma ter pelo menos 20 min dentro do limite semanal
  while (assigned.length > 1 && ctx.run.maxMinutes / assigned.length < 20) assigned.pop();
  const totalShare = assigned.reduce((a, x) => a + shares[x.type], 0) || 1;
  for (const { day, type } of assigned) {
    const minutes = Math.max(15, Math.floor((ctx.run.maxMinutes * shares[type]) / totalShare / 5) * 5);
    days[day].run = runSession(type, Math.min(minutes, ctx.run.maxMinutes), ctx.run.pace);
  }

  // ABS: nos dias de treino, nunca em dia de descanso quando houver dias suficientes
  const absPool = training.filter((d) => d !== legDay).length >= 2 ? training.filter((d) => d !== legDay)
    : training.length >= 2 ? training : [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== legDay);
  const absDays = spread(absPool, training.length >= 4 ? 3 : 2);
  absDays.forEach((d) => { days[d].abs = true; });
  const coreDyn = ['abdominal-crunch', 'bicicleta', 'elevacao-pernas', 'mountain-climber', 'dead-bug'];
  const coreStab = ['prancha', 'prancha-lateral', 'hollow-hold'];
  const absEx = [coreDyn[wIdx % 5], coreDyn[(wIdx + 2) % 5], coreStab[wIdx % 3], coreStab[(wIdx + 1) % 3]];
  const targetReps = Math.round(ctx.abs.maxReps / 10) * 10;
  const targetSeconds = Math.round(ctx.abs.maxSeconds / 10) * 10;

  const runTotalMin = days.reduce((a, d) => a + (d.run?.duration_min || 0), 0);
  const runTotalKm = days.reduce((a, d) => a + (d.run?.distance_km || 0), 0);
  const useKm = ctx.run.maxKm != null && runTotalKm > 0;

  return {
    week_start: weekStart,
    recovery_week: !!ctx.recovery,
    headline: ctx.recovery ? 'Semana de recuperação' : analysis.hasData ? 'Nova semana ajustada ao seu desempenho' : 'Semana inicial',
    rationale: rationaleFor(analysis, ctx),
    days,
    run_challenge: runTotalMin === 0 ? null : {
      title: 'RUN CHALLENGE',
      metric: useKm ? 'km' : 'minutes',
      target: useKm ? Math.round(Math.min(runTotalKm, ctx.run.maxKm) * 10) / 10 : runTotalMin,
      rationale: `Soma das corridas planejadas (${ctx.run.basis}). Sessões perdidas não são compensadas.`,
    },
    abs_challenge: {
      title: 'ABS CHALLENGE',
      target_reps: targetReps,
      target_seconds: targetSeconds,
      exercises: absEx.map((slug) => ({ slug })),
      sessions: absDays,
      rationale: `Meta pela ${ctx.abs.basis}. Divida em ${absDays.length} sessões e pare se houver dor.`,
    },
  };
}

function runSession(type, minutes, pace) {
  const base = {
    leve: { title: 'Corrida leve', effort: 'Esforço 3–4/10: dá para conversar', main: [`${minutes - 10} min em ritmo confortável`] },
    caminhada: { title: 'Caminhada e trote', effort: 'Esforço 3–5/10', main: [`Alterne 3 min caminhando e 1 min trotando por ${minutes - 10} min`] },
    intervalos: { title: 'Intervalos controlados', effort: 'Tiros 7/10, recuperação 3/10', main: [`${Math.max(4, Math.round((minutes - 15) / 3))}× (1 min forte controlado + 2 min leve)`] },
    resistencia: { title: 'Resistência', effort: 'Esforço 4–5/10, constante', main: [`${minutes - 10} min contínuos em ritmo constante`] },
  }[type];
  const distance = pace && type !== 'caminhada' ? Math.round(((minutes - 10) / pace + 10 / (pace * 1.3)) * 10) / 10 : null;
  return {
    type, title: base.title, duration_min: minutes, distance_km: distance, effort: base.effort,
    warmup: '5 min de caminhada rápida + mobilidade de tornozelo e quadril',
    main: base.main,
    cooldown: '5 min caminhando e respiração controlada',
  };
}

function rationaleFor(analysis, ctx) {
  const parts = [];
  if (!analysis.hasData) parts.push('Ainda não há registros: cargas sem histórico ficam a definir por RIR, sem aumento automático.');
  else {
    const up = Object.entries(ctx.allowed).filter(([, a]) => a.basis === 'progredir').map(([s]) => BY_SLUG[s]?.name).filter(Boolean);
    if (up.length) parts.push(`Progressão de carga em: ${up.join(', ')}.`);
    else parts.push('Cargas mantidas: nenhuma progressão confirmada pelos registros.');
  }
  if (analysis.fatigueReasons?.length) parts.push(`Sinais de fadiga: ${analysis.fatigueReasons.join('; ')}. Volume e cargas não aumentam.`);
  if (ctx.recovery) parts.push('Semana de recuperação: menos séries, cargas ~10% menores e corridas mais leves.');
  return parts.join(' ');
}

// ------------------------------------------------------------------ validação antes de publicar
export function validatePlan(plan, ctx) {
  const errors = [];
  const fixes = [];
  const p = structuredClone(plan);
  const { profile } = ctx;
  const avail = new Set(profile.available_days || []);
  const legDay = chooseLegDay(profile);

  if (!p || !Array.isArray(p.days)) return { ok: false, errors: ['plano sem dias'], fixes, plan: p };
  if (/yoga|ioga/i.test(JSON.stringify(p))) errors.push('o plano menciona yoga, que não faz parte do app');

  // normaliza 7 dias
  const days = Array.from({ length: 7 }, (_, d) => p.days.find((x) => x.day === d) || { day: d, strength: null, run: null, abs: false });
  if (p.days.length !== 7 || new Set(p.days.map((d) => d.day)).size !== 7) errors.push('o plano precisa ter exatamente 7 dias (0 a 6)');
  days.forEach((d, i) => { d.date = addDays(ctx.weekStart, i); });
  p.days = days;
  p.week_start = ctx.weekStart;

  const strengthDays = days.filter((d) => d.strength);
  const legDays = strengthDays.filter((d) => d.strength.focus === 'legs');
  if (legDays.length !== 1) errors.push(`deve haver exatamente 1 dia de pernas (encontrados ${legDays.length})`);
  else if (legDays[0].day !== legDay) errors.push(`o dia de pernas deve ser ${legDay} (definido no perfil), não ${legDays[0].day}`);
  if (strengthDays.length > Math.min(5, avail.size)) errors.push('mais dias de musculação do que dias disponíveis');

  for (const d of days) {
    if ((d.strength || d.run) && !avail.has(d.day)) errors.push(`dia ${d.day} não está entre os dias disponíveis`);
    if (d.strength) {
      if (!FOCUS.includes(d.strength.focus)) errors.push(`foco inválido no dia ${d.day}`);
      const exs = d.strength.exercises || [];
      if (exs.length < 2) errors.push(`dia ${d.day} com exercícios insuficientes`);
      const maxEx = clamp(Math.floor((profile.session_minutes || 60) / 9), 3, 7) + 1;
      if (exs.length > maxEx) errors.push(`dia ${d.day} tem exercícios demais para ${profile.session_minutes} min`);
      for (const ex of exs) {
        const cat = BY_SLUG[ex.slug];
        if (!cat) { errors.push(`exercício desconhecido: ${ex.slug}`); continue; }
        if (!hasEquipment(cat, profile.equipment)) errors.push(`${cat.name} exige equipamento que o Lucas não tem`);
        if (cat.region === 'legs' && d.strength.focus !== 'legs') errors.push(`${cat.name} (pernas) fora do dia de pernas (dia ${d.day})`);
        if (!(ex.sets >= 1 && ex.sets <= 6)) errors.push(`${cat.name}: séries fora de 1–6`);
        if (ex.pyramid != null) {
          if (!Array.isArray(ex.pyramid) || ex.pyramid.length < 3 || ex.pyramid.length > 6 || ex.pyramid.some((r) => !(Number.isInteger(r) && r >= 1 && r <= 30))) errors.push(`${cat.name}: pirâmide inválida`);
          else {
            if (ex.sets !== ex.pyramid.length) { fixes.push(`${cat.name}: séries ajustadas à pirâmide`); ex.sets = ex.pyramid.length; }
            ex.reps = `${Math.min(...ex.pyramid)}-${Math.max(...ex.pyramid)}`;
          }
        }
        const [lo, hi] = parseRange(ex.reps);
        if (lo == null || lo < 1 || hi > 30 || lo > hi) errors.push(`${cat.name}: faixa de repetições inválida (${ex.reps})`);
        if (ex.rir == null || ex.rir < 1) { fixes.push(`${cat.name}: RIR ajustado para 1 (sem falha obrigatória)`); ex.rir = 1; }
        // cargas: nunca acima do permitido; sem histórico, sem carga prescrita
        const allowed = ctx.allowed[ex.slug];
        if (ex.load_kg != null) {
          if (!allowed) { fixes.push(`${cat.name}: carga removida (sem histórico)`); ex.load_kg = null; }
          else if (ex.load_kg > allowed.max) { fixes.push(`${cat.name}: carga limitada a ${allowed.max} kg`); ex.load_kg = allowed.max; }
        }
      }
    }
    if (d.run) {
      if (!RUN_TYPES.includes(d.run.type)) errors.push(`tipo de corrida inválido no dia ${d.day}`);
      if (d.day === legDay) errors.push('corrida no mesmo dia do treino de pernas');
      const hard = d.run.type === 'intervalos' || d.run.type === 'resistencia';
      if (hard && (d.day === (legDay + 1) % 7 || d.day === (legDay + 6) % 7)) errors.push(`corrida intensa (${d.run.type}) colada ao dia de pernas`);
      if (hard && ctx.recovery && d.run.type === 'intervalos') errors.push('intervalos em semana de recuperação');
      if (!(d.run.duration_min >= 10 && d.run.duration_min <= 180)) errors.push(`duração de corrida inválida no dia ${d.day}`);
    }
  }

  const activeDays = days.filter((d) => d.strength || d.run).length;
  if (activeDays > MAX_TRAINING_DAYS) errors.push(`${activeDays} dias de treino na semana; o máximo é ${MAX_TRAINING_DAYS}, com pelo menos 2 de descanso`);

  // volume do dia de pernas
  if (legDays.length === 1) {
    const exs = legDays[0].strength.exercises || [];
    const groups = new Set(exs.flatMap((e) => [BY_SLUG[e.slug]?.group, ...(BY_SLUG[e.slug]?.leg_muscles || [])]));
    for (const g of LEG_GROUPS) if (!groups.has(g)) errors.push(`dia de pernas sem ${g}`);
    const legSets = exs.filter((e) => BY_SLUG[e.slug]?.region === 'legs').reduce((a, e) => a + (e.sets || 0), 0);
    if (legSets < 10 || legSets > 28) errors.push(`volume do dia de pernas fora do adequado (${legSets} séries; esperado 10–28)`);
  }

  // corrida: total da semana dentro do limite
  const runMin = days.reduce((a, d) => a + (d.run?.duration_min || 0), 0);
  if (runMin > ctx.run.maxMinutes) errors.push(`corrida total de ${runMin} min acima do limite de ${ctx.run.maxMinutes} min`);
  const rc = p.run_challenge;
  if (!rc && runMin > 0) errors.push('RUN CHALLENGE ausente');
  else if (rc && !['km', 'minutes'].includes(rc.metric)) errors.push('RUN CHALLENGE inválido');
  else if (rc) {
    if (rc.metric === 'km' && ctx.run.maxKm == null) { fixes.push('RUN CHALLENGE convertido para minutos (sem histórico de distância)'); rc.metric = 'minutes'; rc.target = runMin; }
    const cap = rc.metric === 'km' ? ctx.run.maxKm : ctx.run.maxMinutes;
    if (rc.target > cap) { fixes.push(`RUN CHALLENGE limitado a ${cap}`); rc.target = cap; }
    if (!(rc.target > 0)) errors.push('RUN CHALLENGE sem meta');
  }

  const ac = p.abs_challenge;
  if (!ac) errors.push('ABS CHALLENGE ausente');
  else {
    if (ac.target_reps > ctx.abs.maxReps) { fixes.push(`ABS: repetições limitadas a ${ctx.abs.maxReps}`); ac.target_reps = ctx.abs.maxReps; }
    if (ac.target_seconds > ctx.abs.maxSeconds) { fixes.push(`ABS: segundos limitados a ${ctx.abs.maxSeconds}`); ac.target_seconds = ctx.abs.maxSeconds; }
    const exs = ac.exercises || [];
    if (!exs.length || exs.some((e) => BY_SLUG[e.slug]?.region !== 'core')) errors.push('ABS CHALLENGE com exercícios inválidos');
    if (!exs.some((e) => BY_SLUG[e.slug]?.unit === 'seconds') || !exs.some((e) => BY_SLUG[e.slug]?.unit === 'reps')) errors.push('ABS CHALLENGE precisa ter estabilidade (segundos) e movimento dinâmico (repetições)');
    const s = [...new Set(ac.sessions || [])].sort();
    if (s.length < 2) errors.push('ABS CHALLENGE precisa de pelo menos 2 sessões');
    if (s.some((x, i) => i && x - s[i - 1] < 1)) errors.push('sessões de ABS repetidas');
    days.forEach((d) => { d.abs = s.includes(d.day); });
  }

  p.recovery_week = !!ctx.recovery || !!p.recovery_week;
  return { ok: errors.length === 0, errors, fixes, plan: p };
}

// Cópia segura do plano anterior para a nova semana (sem aumento de carga)
export function safeCopyOfPlan(prevPlan, ctx) {
  const p = structuredClone(prevPlan);
  p.week_start = ctx.weekStart;
  p.headline = 'Plano seguro (cópia da semana anterior)';
  p.rationale = 'A geração da nova semana falhou. Este é o plano anterior com cargas mantidas; o sistema vai tentar de novo automaticamente.';
  for (const d of p.days || []) {
    for (const ex of d.strength?.exercises || []) {
      const a = ctx.allowed[ex.slug];
      ex.load_kg = a ? Math.min(a.last, ex.load_kg ?? a.last) : null;
    }
  }
  return p;
}

export const CATALOG_SLUGS = EXERCISES.map((e) => e.slug);

// Decide se o agendador deve gerar a semana de um usuário nesta hora.
// active: plano vigente da semana (ou null); runs: execuções automáticas da semana, mais recente primeiro.
export function cronDecision(active, runs, nowMs, maxAttempts = 6) {
  if (active && !active.is_safe_fallback) return { generate: false, reason: 'plano válido já publicado' };
  if (runs.length >= maxAttempts) return { generate: false, reason: 'limite de tentativas automáticas' };
  const last = runs[0];
  if (last && last.status === 'running' && nowMs - Date.parse(last.started_at) < 10 * 60_000) return { generate: false, reason: 'execução em andamento' };
  return { generate: true, attempt: runs.length + 1, reason: active ? 'nova tentativa após plano seguro' : 'semana sem plano' };
}
