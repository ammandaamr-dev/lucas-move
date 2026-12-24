import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeWeek, doseText } from '../shared/engine.js';
import { buildFixedPlan } from '../shared/fixed.js';
import { BY_SLUG } from '../shared/catalog.js';

const profile = {
  available_days: [0, 1, 2, 3, 4, 5], leg_day: 4, experience: 'iniciante', split_pref: 'auto', session_minutes: 60,
  equipment: ['halteres', 'polia', 'maquinas'], run_history: 'iniciante', weekly_km: 12, weekly_run_minutes: 30, current_lifts: [], abs_baseline: {},
};
const build = (week, input = {}) => buildFixedPlan(profile, analyzeWeek({ profile, ...input }), week);

// Treino como a Amanda escreveu: [exercício, séries e repetições]
const EXPECTED = [
  ['puxada-aberta 2×15 aquecimento + 4×8 a 12', 'puxada-supinada 4×8 a 12', 'puxada-triangulo 4×12 a 15', 'remada-aberta-cabo 4×10 a 12', 'fly-invertido 4×10 a 15', 'remada-alta 4×10 a 15', 'encolhimento-barra 4×8 a 12'],
  ['crucifixo-inclinado 4×10 a 15', 'supino-inclinado 6×8 a 12', 'supino-declinado 4×10 a 12', 'voador-maquina 6×15', 'elevacao-frontal-barra 4×10 a 15', 'elevacao-lateral 4×10 a 15', 'prancha 6×1 min'],
  ['cadeira-extensora 6×15 a 20', 'leg-press 5×8 a 15', 'agachamento-hack 4×8 a 12', 'passada-halteres 4×12 a 15', 'mesa-flexora 4×15 a 20', 'stiff 4×8 a 12', 'abdutora-adutora 4×10 + 10'],
  ['remada-triangulo 5×12 a 15', 'remada-aberta-barra 4×8 a 12', 'meio-terra 4×8 a 12', 'pulldown-corda 5×10 a 15', 'rosca-invertida 4×15', 'panturrilha-leg-180 6×20', 'panturrilha-hack 4×15'],
  ['desenvolvimento-ombros 6×10 a 15', 'elevacao-frontal 4×10 a 15', 'elevacao-lateral 4×10 a 15', 'rosca-martelo 5×8 a 12', 'triceps-barra-reta 5×8 a 12', 'elevacao-pernas 4×15', 'abdominal-maquina 4×15 a 20'],
  null, null,
];
const shape = (plan) => plan.days.map((d) => d.strength && d.strength.exercises.map((e) => `${e.slug} ${doseText(e)}`));

test('treino fixo: igual ao pedido em qualquer semana, com sábado e domingo de descanso', () => {
  for (const w of ['2026-12-21', '2026-12-28', '2027-01-04', '2027-02-08']) {
    const plan = build(w, { recentPlans: Array(8).fill({ is_recovery_week: false }) });
    assert.deepEqual(shape(plan), EXPECTED);
    assert.equal(plan.days[0].date, w);
    assert.equal(plan.recovery_week, false);
    for (const d of plan.days.slice(5)) assert.ok(!d.strength && !d.run && !d.abs);
    assert.equal(plan.days[2].run, null);
    assert.ok(plan.days.every((d) => !d.strength || d.strength.exercises.every((e) => BY_SLUG[e.slug])));
  }
});

test('treino fixo: descansos e observação pedidos', () => {
  const all = build('2026-12-28').days.flatMap((d) => d.strength?.exercises || []);
  assert.deepEqual(all.filter((e) => e.rest_s === 40).map((e) => e.slug), ['voador-maquina', 'prancha', 'elevacao-pernas', 'abdominal-maquina']);
  assert.match(all.find((e) => e.slug === 'panturrilha-leg-180').obs, /10 segundos/);
});

test('treino fixo: só a carga muda com os registros', () => {
  const prevPlan = build('2026-12-21');
  const sessions = [0, 1, 2, 3, 4].map((i) => ({ id: `s${i}`, kind: 'strength', status: 'completed' }));
  const sets = [...[40, 40].map((load_kg) => ({ load_kg, reps: 15 })), ...Array(4).fill({ load_kg: 60, reps: 12 })]
    .map((s) => ({ ...s, exercise_slug: 'puxada-aberta', rir: 2, completed: true, session_id: 's0' }));
  const plan = build('2026-12-28', { prevPlan, sessions, sets });
  assert.deepEqual(shape(plan), EXPECTED);
  assert.equal(plan.days[0].strength.exercises[0].load_kg, 62.5);
  assert.equal(plan.days[0].strength.exercises[1].load_kg, null);
});
