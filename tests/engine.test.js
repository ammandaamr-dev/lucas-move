import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWeek, allowedLoads, buildContext, buildRulePlan, validatePlan, safeCopyOfPlan, cronDecision, absLimits, runLimits } from '../shared/engine.js';
import { BY_SLUG, EXERCISES, LEG_GROUPS } from '../shared/catalog.js';

const WEEK = '2026-12-07';
const EQ = ['barra', 'anilhas', 'rack', 'banco', 'halteres', 'polia', 'maquinas', 'barra_fixa', 'kettlebell', 'elasticos'];
const base = {
  available_days: [0, 1, 2, 3, 4, 5], leg_day: 2, experience: 'intermediario', split_pref: 'auto', session_minutes: 60,
  equipment: EQ, run_history: 'regular', weekly_km: 15, weekly_run_minutes: 100, current_lifts: [], abs_baseline: {},
};

function rng(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }

test('gerador por regras: 2000 perfis aleatórios passam na validação com exatamente um dia de pernas', () => {
  const r = rng(42);
  const pick = (a) => a[Math.floor(r() * a.length)];
  for (let i = 0; i < 2000; i++) {
    const days = [0, 1, 2, 3, 4, 5, 6].filter(() => r() < 0.6);
    if (!days.length) days.push(Math.floor(r() * 7));
    const profile = {
      ...base, available_days: days, leg_day: pick(days), experience: pick(['iniciante', 'intermediario', 'avancado']),
      split_pref: pick(['upper_ab', 'push_pull', 'full_upper', 'auto']), session_minutes: pick([30, 45, 60, 90, 120]),
      equipment: EQ.filter(() => r() < 0.5), run_history: pick(['nunca', 'iniciante', 'regular', 'experiente']), weekly_km: pick([0, 5, 20]),
    };
    const a = analyzeWeek({ profile });
    const ctx = buildContext(profile, a, WEEK);
    const v = validatePlan(buildRulePlan(profile, a, WEEK, ctx), ctx);
    assert.ok(v.ok, `${JSON.stringify(profile)} -> ${v.errors.join('; ')}`);
    const legDays = v.plan.days.filter((d) => d.strength?.focus === 'legs');
    assert.equal(legDays.length, 1);
    assert.equal(legDays[0].day, profile.leg_day);
    for (const d of v.plan.days) {
      if (d.strength && d.strength.focus !== 'legs') assert.ok(d.strength.exercises.every((e) => BY_SLUG[e.slug].region !== 'legs'));
      if (d.run) assert.notEqual(d.day, profile.leg_day);
    }
    assert.ok(!/yoga/i.test(JSON.stringify(v.plan)));
  }
});

test('validação rejeita segundo dia de pernas, pernas fora do dia e corrida no dia de pernas', () => {
  const a = analyzeWeek({ profile: base });
  const ctx = buildContext(base, a, WEEK);
  const good = buildRulePlan(base, a, WEEK, ctx);
  assert.ok(validatePlan(good, ctx).ok);

  const twoLegs = structuredClone(good);
  twoLegs.days[4].strength = structuredClone(good.days[2].strength);
  assert.match(validatePlan(twoLegs, ctx).errors.join(), /exatamente 1 dia de pernas/);

  const legOnUpper = structuredClone(good);
  const upperDay = legOnUpper.days.find((d) => d.strength && d.strength.focus !== 'legs');
  upperDay.strength.exercises.push({ slug: 'agachamento-livre', sets: 3, reps: '5-6', rest_s: 150, rir: 2, load_kg: null, note: '' });
  assert.match(validatePlan(legOnUpper, ctx).errors.join(), /fora do dia de pernas/);

  const runOnLegs = structuredClone(good);
  runOnLegs.days[2].run = { type: 'leve', title: 'x', duration_min: 20, distance_km: null, effort: '', warmup: '', main: [], cooldown: '' };
  assert.match(validatePlan(runOnLegs, ctx).errors.join(), /mesmo dia do treino de pernas/);

  const hardAfter = structuredClone(good);
  hardAfter.days[3].run = { type: 'intervalos', title: 'x', duration_min: 20, distance_km: null, effort: '', warmup: '', main: [], cooldown: '' };
  assert.match(validatePlan(hardAfter, ctx).errors.join(), /colada ao dia de pernas/);

  const wrongDay = structuredClone(good);
  [wrongDay.days[2].strength, wrongDay.days[0].strength] = [wrongDay.days[0].strength, wrongDay.days[2].strength];
  assert.match(validatePlan(wrongDay, ctx).errors.join(), /dia de pernas deve ser 2/);
});

test('validação rejeita yoga, exercício desconhecido, equipamento ausente e falta de grupo de pernas', () => {
  const a = analyzeWeek({ profile: base });
  const ctx = buildContext(base, a, WEEK);
  const good = buildRulePlan(base, a, WEEK, ctx);
  const yoga = structuredClone(good); yoga.rationale = 'Inclui yoga restaurativa';
  assert.match(validatePlan(yoga, ctx).errors.join(), /yoga/);
  const unknown = structuredClone(good); unknown.days[0].strength.exercises[0].slug = 'inventado';
  assert.match(validatePlan(unknown, ctx).errors.join(), /desconhecido/);
  const noEq = { ...base, equipment: [] };
  const ctx2 = buildContext(noEq, a, WEEK);
  assert.match(validatePlan(good, ctx2).errors.join(), /equipamento/);
  const noCalf = structuredClone(good);
  noCalf.days[2].strength.exercises = noCalf.days[2].strength.exercises.filter((e) => BY_SLUG[e.slug].group !== 'panturrilhas');
  assert.match(validatePlan(noCalf, ctx).errors.join(), /sem panturrilhas/);
});

test('cargas: sem histórico não há carga; acima do permitido é limitada; RIR 0 vira 1', () => {
  const a = analyzeWeek({ profile: base });
  const ctx = buildContext(base, a, WEEK);
  const p = buildRulePlan(base, a, WEEK, ctx);
  const ex = p.days[0].strength.exercises[0];
  ex.load_kg = 140; ex.rir = 0;
  const v = validatePlan(p, ctx);
  assert.ok(v.ok);
  assert.equal(v.plan.days[0].strength.exercises[0].load_kg, null);
  assert.equal(v.plan.days[0].strength.exercises[0].rir, 1);
});

function weekWith({ sets, pain = false, completed = true }) {
  const prev = buildRulePlan(base, analyzeWeek({ profile: base }), '2026-11-30');
  const sessions = [{ id: 's1', kind: 'strength', status: completed ? 'completed' : 'in_progress', pain_flag: pain }];
  return { profile: base, prevPlan: prev, sets: sets.map((s) => ({ session_id: 's1', completed: true, ...s })), sessions, runs: [], absEntries: [], recentPlans: [] };
}

test('progressão: só sobe com todas as séries no topo da faixa e RIR ≥ 2', () => {
  const prev = buildRulePlan(base, analyzeWeek({ profile: base }), '2026-11-30');
  const main = prev.days[2].strength.exercises[0]; // agachamento, 4x4-6
  const sets = Array.from({ length: main.sets }, () => ({ exercise_slug: main.slug, load_kg: 80, reps: 8, rir: 2 }));
  const input = weekWith({ sets });
  input.prevPlan = prev;
  input.sessions = [
    { id: 's1', kind: 'strength', status: 'completed', pain_flag: false },
    ...prev.days.filter((d) => d.strength).slice(1).map((_, i) => ({ id: `o${i}`, kind: 'strength', status: 'completed', pain_flag: false })),
  ];
  const up = allowedLoads(analyzeWeek(input));
  assert.equal(up[main.slug].basis, 'progredir');
  assert.equal(up[main.slug].max, 84); // +5% limitado (80 * 0,05 = 4)

  const short = structuredClone(input); short.sets[0].reps = 5;
  assert.equal(allowedLoads(analyzeWeek(short))[main.slug].max, 80);

  const hard = structuredClone(input); hard.sets.forEach((s) => { s.rir = 1; });
  assert.equal(allowedLoads(analyzeWeek(hard))[main.slug].max, 80);

  const pain = structuredClone(input); pain.sessions[0].pain_flag = true;
  const ap = analyzeWeek(pain);
  assert.ok(ap.fatigue);
  assert.equal(allowedLoads(ap)[main.slug].max, 80);

  assert.equal(allowedLoads(analyzeWeek(input), { recovery: true })[main.slug].max, 72);
});

test('cargas do perfil servem de referência, sem aumento automático', () => {
  const profile = { ...base, current_lifts: [{ slug: 'supino-reto', load_kg: 60, reps: 8 }] };
  const al = allowedLoads(analyzeWeek({ profile }));
  assert.deepEqual(al['supino-reto'], { max: 60, last: 60, basis: 'manter' });
});

test('limites: corrida e ABS não crescem com fadiga e sem dados são conservadores', () => {
  const a0 = analyzeWeek({ profile: { ...base, weekly_km: 0, weekly_run_minutes: null, run_history: 'nunca' } });
  assert.equal(runLimits(a0, { run_history: 'nunca' }).maxMinutes, 66);
  assert.equal(runLimits(a0, { run_history: 'nunca' }).maxKm, null);
  assert.equal(absLimits(a0, {}).basis, 'meta inicial conservadora');

  const ok = { abs: { reps: 400, seconds: 600, targetReps: 400, targetSeconds: 600 }, fatigue: false, painFlags: 0, runs: {} };
  assert.equal(absLimits(ok, {}).maxReps, 460);
  const missed = { ...ok, abs: { reps: 100, seconds: 100, targetReps: 400, targetSeconds: 600 } };
  assert.ok(absLimits(missed, {}).maxReps <= 400);
  const tired = { ...ok, fatigue: true };
  assert.ok(absLimits(tired, {}).maxReps < 460);

  const runs = { runs: { sessions: 3, totalMin: 100, totalKm: 15, plannedMin: 100 }, fatigue: false };
  assert.equal(runLimits(runs, base).maxMinutes, 110);
  assert.equal(runLimits({ ...runs, fatigue: true }, base).maxMinutes, 90);
});

test('ABS: excesso da IA é limitado e precisa de estabilidade e dinâmico', () => {
  const a = analyzeWeek({ profile: base });
  const ctx = buildContext(base, a, WEEK);
  const p = buildRulePlan(base, a, WEEK, ctx);
  p.abs_challenge.target_reps = 5000;
  const v = validatePlan(p, ctx);
  assert.equal(v.plan.abs_challenge.target_reps, ctx.abs.maxReps);
  const noStab = structuredClone(p);
  noStab.abs_challenge.exercises = [{ slug: 'abdominal-crunch' }];
  assert.match(validatePlan(noStab, ctx).errors.join(), /estabilidade/);
});

test('plano seguro: cópia da semana anterior mantém cargas e passa na validação', () => {
  const profile = { ...base, current_lifts: [{ slug: 'agachamento-livre', load_kg: 100, reps: 5 }] };
  const a = analyzeWeek({ profile });
  const prevCtx = buildContext(profile, a, '2026-11-30');
  const prev = buildRulePlan(profile, a, '2026-11-30', prevCtx);
  prev.days[2].strength.exercises[0].load_kg = 120; // valor indevido no plano antigo
  const ctx = buildContext(profile, a, WEEK);
  const v = validatePlan(safeCopyOfPlan(prev, ctx), ctx);
  assert.ok(v.ok, v.errors.join());
  assert.equal(v.plan.days[2].strength.exercises[0].load_kg, 100);
  assert.equal(v.plan.week_start, WEEK);
  assert.equal(v.plan.days[0].date, WEEK);
});

test('agendador: decide gerar, repetir após falha e parar no limite', () => {
  const now = Date.parse('2026-12-07T03:01:00Z');
  assert.equal(cronDecision(null, [], now).generate, true);
  assert.equal(cronDecision({ is_safe_fallback: false }, [], now).generate, false);
  const retry = cronDecision({ is_safe_fallback: true }, [{ status: 'fallback', started_at: '2026-12-07T02:01:00Z' }], now);
  assert.deepEqual([retry.generate, retry.attempt], [true, 2]);
  assert.equal(cronDecision(null, [{ status: 'running', started_at: '2026-12-07T02:58:00Z' }], now).generate, false);
  assert.equal(cronDecision(null, Array(6).fill({ status: 'failed', started_at: '2026-12-07T00:00:00Z' }), now).generate, false);
});

test('catálogo: todo exercício tem instruções, erros, alternativa válida e pernas cobrem os 4 grupos', () => {
  for (const e of EXERCISES) {
    assert.ok(e.cues.length && e.errors.length, e.slug);
    assert.ok(BY_SLUG[e.alternative], `${e.slug} -> ${e.alternative}`);
  }
  const legGroups = new Set(EXERCISES.filter((e) => e.region === 'legs').map((e) => e.group));
  for (const g of LEG_GROUPS) assert.ok(legGroups.has(g));
});

test('semana: 5 dias de treino e 2 de descanso quando há 6 ou 7 dias disponíveis', () => {
  const lucas = { ...base, experience: 'iniciante', available_days: [0, 1, 2, 3, 4, 5], leg_day: 4, run_history: 'iniciante',
    equipment: ['anilhas', 'rack', 'halteres', 'banco', 'polia', 'maquinas', 'barra_fixa', 'esteira'] };
  for (const p of [lucas, { ...base, available_days: [0, 1, 2, 3, 4, 5, 6], leg_day: 3 }, { ...base, experience: 'avancado' }]) {
    const a = analyzeWeek({ profile: p });
    const ctx = buildContext(p, a, WEEK);
    const v = validatePlan(buildRulePlan(p, a, WEEK, ctx), ctx);
    assert.ok(v.ok, v.errors.join('; '));
    const train = v.plan.days.filter((d) => d.strength);
    const rest = v.plan.days.filter((d) => !d.strength && !d.run && !d.abs);
    assert.equal(train.length, 5);
    assert.equal(rest.length, 2);
    assert.equal(train.filter((d) => d.strength.focus === 'legs').length, 1);
    assert.ok(v.plan.days.every((d) => !d.run || d.strength), 'corrida só em dia de treino');
  }
  // plano com 6 dias de atividade é rejeitado
  const p = { ...base };
  const a = analyzeWeek({ profile: p });
  const ctx = buildContext(p, a, WEEK);
  const plan = buildRulePlan(p, a, WEEK, ctx);
  const restDay = plan.days.find((d) => !d.strength && p.available_days.includes(d.day));
  restDay.run = { type: 'leve', title: 'x', duration_min: 15, distance_km: null, effort: '', warmup: '', main: [], cooldown: '' };
  assert.ok(validatePlan(plan, ctx).errors.some((e) => /máximo é 5/.test(e)));
});

test('repetições: séries de 10 ou pirâmide; pirâmide inválida é rejeitada', async () => {
  const { PYRAMIDS } = await import('../shared/engine.js');
  const shapes = Object.values(PYRAMIDS).map((p) => p.join('-'));
  for (const w of ['2026-11-30', '2026-12-07']) {
    const a = analyzeWeek({ profile: base });
    const ctx = buildContext(base, a, w);
    const v = validatePlan(buildRulePlan(base, a, w, ctx), ctx);
    assert.ok(v.ok, v.errors.join('; '));
    for (const d of v.plan.days.filter((x) => x.strength)) {
      const [main, ...rest] = d.strength.exercises;
      assert.ok(shapes.includes(main.pyramid.join('-')));
      assert.equal(main.sets, main.pyramid.length);
      for (const e of rest) { assert.equal(e.pyramid, null); assert.equal(e.reps, '10'); }
    }
  }
  const a = analyzeWeek({ profile: base });
  const ctx = buildContext(base, a, WEEK);
  const plan = buildRulePlan(base, a, WEEK, ctx);
  plan.days.find((d) => d.strength).strength.exercises[0].pyramid = [12, 0, 8];
  assert.ok(validatePlan(plan, ctx).errors.some((e) => /pirâmide inválida/.test(e)));
});
