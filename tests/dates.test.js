import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dow, localNow, monthGrid, monthStats, periodStats, shiftMonth, weekStartOf } from '../shared/dates.js';

test('semana começa na segunda', () => {
  assert.equal(weekStartOf('2026-12-06'), '2026-11-30'); // domingo
  assert.equal(weekStartOf('2026-12-07'), '2026-12-07'); // segunda
  assert.equal(weekStartOf('2027-01-01'), '2026-12-28'); // virada de ano
  assert.equal(dow('2026-12-07'), 0);
});

test('segunda 00h no fuso do usuário, não em UTC', () => {
  // 03:30 UTC de segunda = 00:30 em São Paulo (UTC-3)
  const sp = localNow('America/Sao_Paulo', new Date('2026-12-07T03:30:00Z'));
  assert.deepEqual([sp.date, sp.hour, sp.dow, sp.weekStart], ['2026-12-07', 0, 0, '2026-12-07']);
  // 02:30 UTC ainda é domingo em São Paulo
  const before = localNow('America/Sao_Paulo', new Date('2026-12-07T02:30:00Z'));
  assert.deepEqual([before.date, before.weekStart], ['2026-12-06', '2026-11-30']);
  // Lisboa (UTC+0 no inverno) e Tóquio (UTC+9)
  assert.equal(localNow('Europe/Lisbon', new Date('2026-12-07T00:10:00Z')).weekStart, '2026-12-07');
  assert.equal(localNow('Asia/Tokyo', new Date('2026-12-06T15:05:00Z')).weekStart, '2026-12-07');
});

test('calendário: grade do mês e mudança de mês e de ano', () => {
  const dec = monthGrid(2026, 11);
  assert.equal(dec.first, '2026-12-01');
  assert.equal(dec.last, '2026-12-31');
  assert.equal(dec.weeks[0][0].date, '2026-11-30');
  assert.equal(dec.weeks[0][0].inMonth, false);
  assert.equal(dec.weeks.at(-1)[6].date, '2027-01-03');
  const feb = monthGrid(2028, 1);
  assert.equal(feb.last, '2028-02-29');
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
  assert.deepEqual(shiftMonth(2027, 0, -1), { year: 2026, month: 11 });
  for (const m of [0, 1, 5, 11]) {
    const g = monthGrid(2026, m);
    assert.ok(g.weeks.every((w) => w.length === 7 && dow(w[0].date) === 0));
    assert.equal(g.weeks.flat().filter((c) => c.inMonth).length, Number(g.last.slice(8)));
  }
});

test('contagens: dias ativos distintos, sessões concluídas e limites do mês', () => {
  const acts = [
    { date: '2026-11-30', kind: 'strength', completed: true }, // fora de dezembro
    { date: '2026-12-01', kind: 'strength', completed: true },
    { date: '2026-12-01', kind: 'run', completed: true }, // mesmo dia: 1 dia ativo, 2 sessões
    { date: '2026-12-02', kind: 'abs', completed: true },
    { date: '2026-12-03', kind: 'run', completed: false }, // não concluída não conta
    { date: '2026-12-31', kind: 'run', completed: true },
    { date: '2027-01-01', kind: 'run', completed: true }, // fora de dezembro
  ];
  const s = monthStats(acts, 2026, 11);
  assert.equal(s.activeDays, 3);
  assert.equal(s.sessions, 4);
  assert.deepEqual(s.byDay['2026-12-01'], ['run', 'strength']);
  assert.equal(s.byDay['2026-12-03'], undefined);
  const jan = monthStats(acts, 2027, 0);
  assert.equal(jan.activeDays, 1);
  const nov = monthStats(acts, 2026, 10);
  assert.equal(nov.activeDays, 1);
  const week = periodStats(acts, '2026-11-30', addDays('2026-11-30', 6));
  assert.equal(week.activeDays, 3);
  assert.equal(week.perWeek, 3);
});

test('sem registros: zero, sem inventar números', () => {
  const s = monthStats([], 2026, 11);
  assert.deepEqual([s.activeDays, s.sessions], [0, 0]);
});
