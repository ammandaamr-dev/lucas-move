import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { activities, loadSeries, records, weeklySeries } from '../lib/stats.js';
import { BY_SLUG } from '@shared/catalog.js';
import { DOW_SHORT, MONTHS, monthGrid, monthStats, shiftMonth, DOW_LONG, dow } from '@shared/dates.js';
import { BarChart, Empty, Icon, LineChart, Stat } from '../components/ui.jsx';
import { kindName } from '../components/plan.jsx';

const br = (s) => s.split('-').reverse().slice(0, 2).join('/');

export default function History() {
  const store = useStore();
  const [ym, setYm] = useState(() => ({ year: Number(store.now.date.slice(0, 4)), month: Number(store.now.date.slice(5, 7)) - 1 }));
  const [sel, setSel] = useState(store.now.date);
  const acts = useMemo(() => activities(store), [store]);
  const grid = monthGrid(ym.year, ym.month);
  const stats = monthStats(acts, ym.year, ym.month);
  const recs = records(store.sets, store.sessions);
  const weeks = weeklySeries(store, store.now.date, 8);
  const hasAny = acts.some((a) => a.completed);

  return (
    <div className="stack">
      <h1 className="display">Histórico</h1>

      <section className="card">
        <div className="cal-head">
          <button className="btn-icon" aria-label="Mês anterior" onClick={() => setYm(shiftMonth(ym.year, ym.month, -1))}><Icon name="back" /></button>
          <h2>{MONTHS[ym.month]} {ym.year}</h2>
          <button className="btn-icon" aria-label="Próximo mês" onClick={() => setYm(shiftMonth(ym.year, ym.month, 1))}><Icon name="chevron" /></button>
        </div>
        <table className="cal" aria-label={`Calendário de ${MONTHS[ym.month]}`}>
          <thead><tr>{DOW_SHORT.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
          <tbody>
            {grid.weeks.map((w) => (
              <tr key={w[0].date}>
                {w.map((c) => {
                  const kinds = stats.byDay[c.date] || [];
                  return (
                    <td key={c.date}>
                      <button className={`cal-day ${c.inMonth ? '' : 'out'} ${c.date === store.now.date ? 'today' : ''} ${sel === c.date ? 'sel' : ''} ${kinds.length ? 'active' : ''}`}
                        onClick={() => setSel(c.date)} aria-label={`${br(c.date)}${kinds.length ? `: ${kinds.map(kindName).join(', ')}` : ''}`}>
                        <span>{Number(c.date.slice(8))}</span>
                        <span className="cal-dots">{kinds.map((k) => <i key={k} className={`dot-k k-${k} ok`} />)}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="stats-row">
          <Stat label="dias ativos" value={stats.activeDays} />
          <Stat label="sessões concluídas" value={stats.sessions} />
          <Stat label="dias ativos por semana" value={stats.perWeek} />
        </div>
        <DayDetail date={sel} />
      </section>

      {!hasAny ? (
        <section className="card"><Empty icon="calendar" title="Sem registros ainda">Gráficos, recordes e frequência aparecem conforme você registra treinos, corridas e o ABS CHALLENGE.</Empty></section>
      ) : (
        <>
          <LoadChart recs={recs} />
          <section className="card">
            <div className="card-head"><h2>Volume semanal de musculação</h2><span className="muted small">kg × reps</span></div>
            <BarChart points={weeks.map((w) => ({ x: br(w.week), short: br(w.week), y: w.volume }))} unit=" kg" label="Volume por semana" />
          </section>
          <section className="card">
            <div className="card-head"><h2>Corrida por semana</h2><span className="muted small">{weeks.some((w) => w.km) ? 'km' : 'min'}</span></div>
            <BarChart tone="light" points={weeks.map((w) => ({ x: br(w.week), short: br(w.week), y: weeks.some((x) => x.km) ? w.km : w.min }))} label="Corrida por semana" />
          </section>
          <section className="card">
            <div className="card-head"><h2>Frequência</h2><span className="muted small">dias ativos por semana</span></div>
            <BarChart tone="fire" points={weeks.map((w) => ({ x: br(w.week), short: br(w.week), y: w.activeDays }))} label="Dias ativos por semana" />
          </section>
          <section className="card">
            <div className="card-head"><h2><Icon name="trophy" /> Recordes pessoais</h2></div>
            {recs.length === 0 ? <p className="muted">Registre séries com carga para ver recordes.</p> : (
              <ul className="records">
                {recs.map((r) => <li key={r.slug}><span>{r.name}</span><b>{r.maxLoad} kg × {r.maxLoadReps}</b><small>{r.e1rm ? `1RM estimado ${r.e1rm} kg` : 'reps acima de 10: sem estimativa'}{r.maxLoadDate ? ` · ${br(r.maxLoadDate)}` : ''}</small></li>)}
              </ul>
            )}
          </section>
        </>
      )}

      <section className="card">
        <div className="card-head"><h2>Semanas anteriores</h2></div>
        {store.plans.filter((p) => p.status === 'archived').length === 0 ? <p className="muted">As semanas arquivadas ficam guardadas aqui.</p> : (
          <ul className="past">
            {store.plans.filter((p) => p.status === 'archived').map((p) => (
              <li key={p.id}><span>Semana de {br(p.week_start)}</span><b>{p.plan.headline}</b>{p.is_recovery_week && <span className="chip chip-blue">recuperação</span>}</li>
            ))}
          </ul>
        )}
        <p className="small muted">Veja qualquer semana completa na aba Treinos, no seletor de semana.</p>
      </section>
    </div>
  );
}

function DayDetail({ date }) {
  const store = useStore();
  const sessions = store.sessions.filter((s) => s.date === date);
  const runs = store.runs.filter((r) => r.date === date);
  const entries = store.entries.filter((e) => e.date === date);
  const absReps = entries.reduce((a, e) => a + (e.reps || 0), 0);
  const absSec = entries.reduce((a, e) => a + (e.seconds || 0), 0);
  const items = [];
  for (const s of sessions.filter((x) => x.kind === 'strength')) {
    const sets = store.sets.filter((x) => x.session_id === s.id);
    const exs = [...new Set(sets.map((x) => BY_SLUG[x.exercise_slug]?.name || x.exercise_slug))];
    items.push(<li key={s.id}><Icon name="dumbbell" size={16} /> <b>{s.title || 'Musculação'}</b> · {s.status === 'completed' ? 'concluído' : 'em andamento'} · {sets.length} séries{exs.length ? ` (${exs.join(', ')})` : ''}{s.pain_flag ? ' · dor relatada' : ''}</li>);
  }
  for (const r of runs) items.push(<li key={r.id}><Icon name="run" size={16} /> <b>Corrida</b> · {r.distance_km ? `${r.distance_km} km · ` : ''}{r.duration_min} min · esforço {r.effort}/10{r.completed ? '' : ' · não concluída'}</li>);
  if (entries.length) items.push(<li key="abs"><Icon name="flame" size={16} /> <b>ABS</b> · {absReps} reps · {absSec} s</li>);
  return (
    <div className="day-detail">
      <h3>{DOW_LONG[dow(date)]}, {br(date)}</h3>
      {items.length ? <ul>{items}</ul> : <p className="muted small">Nada registrado neste dia.</p>}
    </div>
  );
}

function LoadChart({ recs }) {
  const store = useStore();
  const [slug, setSlug] = useState(recs[0]?.slug || '');
  const series = slug ? loadSeries(store.sets, store.sessions, slug) : [];
  if (!recs.length) return null;
  return (
    <section className="card">
      <div className="card-head"><h2>Evolução de carga</h2>
        <select aria-label="Exercício" value={slug} onChange={(e) => setSlug(e.target.value)}>
          {recs.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
        </select>
      </div>
      {series.length ? <LineChart points={series.map((p) => ({ x: br(p.date), y: p.load }))} unit=" kg" label="Maior carga por dia" /> : <p className="muted">Sem séries com carga.</p>}
      {series.some((p) => p.e1rm) && <p className="small muted">1RM estimado mais recente: {series.filter((p) => p.e1rm).at(-1).e1rm} kg (fórmula de Epley, séries até 10 reps)</p>}
    </section>
  );
}
