// Datas como strings 'YYYY-MM-DD' (dia civil), sempre calculadas em UTC para não depender
// do fuso da máquina. O fuso do usuário entra só em `localNow`.

const pad = (n) => String(n).padStart(2, '0');

export function ymd(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function addDays(s, n) {
  const d = parseYmd(s);
  d.setUTCDate(d.getUTCDate() + n);
  return ymd(d);
}
// 0 = segunda ... 6 = domingo
export function dow(s) {
  return (parseYmd(s).getUTCDay() + 6) % 7;
}
export function weekStartOf(s) {
  return addDays(s, -dow(s));
}
export function diffDays(a, b) {
  return Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
}

// Data, hora e dia da semana locais no fuso do usuário
export function localNow(timeZone, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, hour: Number(parts.hour), minute: Number(parts.minute), dow: dow(date), weekStart: weekStartOf(date) };
}

export function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

export const DOW_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const DOW_LONG = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function shiftMonth(year, month, delta) {
  // month 0-11
  const t = year * 12 + month + delta;
  return { year: Math.floor(t / 12), month: ((t % 12) + 12) % 12 };
}

// Grade do mês começando na segunda; cada célula traz a data e se pertence ao mês
export function monthGrid(year, month) {
  const first = ymd(new Date(Date.UTC(year, month, 1)));
  const last = ymd(new Date(Date.UTC(year, month + 1, 0)));
  const start = weekStartOf(first);
  const end = addDays(weekStartOf(last), 6);
  const weeks = [];
  for (let d = start; d <= end; d = addDays(d, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const date = addDays(d, i);
      return { date, inMonth: date >= first && date <= last };
    }));
  }
  return { first, last, weeks };
}

// activities: [{date, kind: 'strength'|'run'|'abs', completed: bool}]
// Conta só registros reais concluídos. Dias ativos são datas distintas.
export function periodStats(activities, from, to) {
  const inRange = activities.filter((a) => a.completed && a.date >= from && a.date <= to);
  const byDay = {};
  for (const a of inRange) {
    (byDay[a.date] ||= new Set()).add(a.kind);
  }
  const byKind = { strength: 0, run: 0, abs: 0 };
  for (const a of inRange) byKind[a.kind] = (byKind[a.kind] || 0) + 1;
  const activeDays = Object.keys(byDay).length;
  const weeks = Math.max(1, (diffDays(from, to) + 1) / 7);
  return {
    activeDays,
    sessions: inRange.length,
    byKind,
    byDay: Object.fromEntries(Object.entries(byDay).map(([k, v]) => [k, [...v].sort()])),
    perWeek: Math.round((activeDays / weeks) * 10) / 10,
  };
}

export function monthStats(activities, year, month) {
  const { first, last } = monthGrid(year, month);
  return periodStats(activities, first, last);
}
