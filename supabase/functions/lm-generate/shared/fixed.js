// Treino fixo semanal do Lucas: a mesma semana se repete toda segunda, de segunda a sexta,
// com sábado e domingo de descanso. Enquanto FIXED_WEEK existir, ele substitui a musculação
// gerada por IA ou por regras. Exercícios, ordem, séries, repetições e observações são os
// definidos pela Amanda; o app só sugere a carga pelos registros. Corrida e desafios seguem o motor.

import { BY_SLUG } from './catalog.js';
import { buildContext, buildRulePlan } from './engine.js';

// Descansos definidos no treino; os demais usam o padrão do app.
const REST = { compound: 120, isolated: 75 };
const X = (slug, sets, reps, extra = {}) => ({ slug, sets, reps, rest_s: BY_SLUG[slug].compound ? REST.compound : REST.isolated, ...extra });

const WARMUP_UPPER = ['5 min de remo ou polichinelos leves', 'Rotação de ombros com elástico ou bastão'];
const WARMUP_LEGS = ['5 min de bike ou caminhada leve', 'Mobilidade de quadril e tornozelo (2 min)'];

export const FIXED_WEEK = [
  { day: 0, focus: 'upper', title: 'Costas, ombro e trapézio', warmup: WARMUP_UPPER, exercises: [
    X('puxada-aberta', 6, '8 a 12', { warmup_sets: 2, warmup_reps: 15 }),
    X('puxada-supinada', 4, '8 a 12'),
    X('puxada-triangulo', 4, '12 a 15'),
    X('remada-aberta-cabo', 4, '10 a 12'),
    X('fly-invertido', 4, '10 a 15'),
    X('remada-alta', 4, '10 a 15'),
    X('encolhimento-barra', 4, '8 a 12'),
  ] },
  { day: 1, focus: 'upper', title: 'Peito, ombro e abdômen', warmup: WARMUP_UPPER, exercises: [
    X('crucifixo-inclinado', 4, '10 a 15'),
    X('supino-inclinado', 6, '8 a 12'),
    X('supino-declinado', 4, '10 a 12'),
    X('voador-maquina', 6, '15', { rest_s: 40 }),
    X('elevacao-frontal-barra', 4, '10 a 15'),
    X('elevacao-lateral', 4, '10 a 15'),
    X('prancha', 6, '60', { unit: 'seconds', rest_s: 40 }),
  ] },
  { day: 2, focus: 'legs', title: 'Pernas completo', warmup: WARMUP_LEGS, exercises: [
    X('cadeira-extensora', 6, '15 a 20'),
    X('leg-press', 5, '8 a 15'),
    X('agachamento-hack', 4, '8 a 12'),
    X('passada-halteres', 4, '12 a 15'),
    X('mesa-flexora', 4, '15 a 20'),
    X('stiff', 4, '8 a 12'),
    X('abdutora-adutora', 4, '10 + 10', { obs: '10 reps na abdutora e 10 na adutora em cada série.' }),
  ] },
  { day: 3, focus: 'upper', title: 'Costas, antebraço e panturrilha', warmup: WARMUP_UPPER, exercises: [
    X('remada-triangulo', 5, '12 a 15'),
    X('remada-aberta-barra', 4, '8 a 12'),
    X('meio-terra', 4, '8 a 12'),
    X('pulldown-corda', 5, '10 a 15'),
    X('rosca-invertida', 4, '15'),
    X('panturrilha-leg-180', 6, '20', { obs: 'Ao finalizar as 20 reps, segure a contração ao máximo, alongado, por 10 segundos.' }),
    X('panturrilha-hack', 4, '15'),
  ] },
  { day: 4, focus: 'upper', title: 'Ombros, braço e abdômen', warmup: WARMUP_UPPER, exercises: [
    X('desenvolvimento-ombros', 6, '10 a 15'),
    X('elevacao-frontal', 4, '10 a 15'),
    X('elevacao-lateral', 4, '10 a 15'),
    X('rosca-martelo', 5, '8 a 12'),
    X('triceps-barra-reta', 5, '8 a 12'),
    X('elevacao-pernas', 4, '15', { rest_s: 40 }),
    X('abdominal-maquina', 4, '15 a 20', { rest_s: 40 }),
  ] },
];

function loadNote(allowed) {
  if (!allowed) return 'Escolha uma carga que permita completar a faixa de repetições com boa técnica e registre.';
  if (allowed.basis === 'progredir') return `Subiu de ${allowed.last} kg: todas as séries completas no topo da faixa.`;
  return 'Mantenha a carga até completar todas as séries no topo da faixa.';
}

export function buildFixedPlan(profile, analysis, weekStart, week = FIXED_WEEK) {
  // o treino é o mesmo toda semana: sem semana de recuperação automática
  const legDay = week.find((d) => d.focus === 'legs').day;
  const p = { ...profile, available_days: week.map((d) => d.day), leg_day: legDay };
  const ctx = buildContext(p, analysis, weekStart, { recovery: false });
  const plan = buildRulePlan(p, analysis, weekStart, ctx);
  for (const d of plan.days) {
    const fixed = week.find((f) => f.day === d.day);
    d.strength = fixed ? {
      focus: fixed.focus,
      title: fixed.title,
      warmup: [...fixed.warmup],
      exercises: fixed.exercises.map((ex) => {
        const allowed = ctx.allowed[ex.slug];
        const bodyweight = BY_SLUG[ex.slug].region === 'core';
        return { ...ex, rir: null, pyramid: null, load_kg: bodyweight ? null : allowed?.max ?? null, note: bodyweight ? null : loadNote(allowed) };
      }),
    } : null;
  }
  return {
    ...plan,
    fixed: true,
    headline: 'Treino fixo da semana',
    rationale: 'O mesmo treino toda semana, de segunda a sexta, com descanso no sábado e no domingo. As cargas sugeridas seguem os seus registros.',
  };
}
