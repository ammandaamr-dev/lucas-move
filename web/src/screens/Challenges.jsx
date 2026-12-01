import { useState } from 'react';
import { useStore, uid } from '../lib/store.jsx';
import { weekProgress } from '../lib/stats.js';
import { BY_SLUG } from '@shared/catalog.js';
import { addDays, diffDays, DOW_SHORT, dow } from '@shared/dates.js';
import { Bar, Empty, Icon } from '../components/ui.jsx';

const br = (s) => s.split('-').reverse().slice(0, 2).join('/');

export default function Challenges() {
  const store = useStore();
  const ws = store.now.weekStart;
  const prog = weekProgress(store, ws);
  const past = store.challenges.filter((c) => c.week_start < ws).slice(0, 6);

  return (
    <div className="stack">
      <h1 className="display">Desafios</h1>
      {prog.abs ? <AbsChallenge prog={prog} /> : <section className="card"><Empty icon="flame" title="Sem ABS CHALLENGE nesta semana">O desafio chega junto com o plano semanal.</Empty></section>}
      {prog.run ? <RunChallenge prog={prog} /> : <section className="card"><Empty icon="run" title="Sem RUN CHALLENGE nesta semana">Quando o plano tiver corridas, a meta acumulada aparece aqui.</Empty></section>}
      {past.length > 0 && (
        <section className="card">
          <div className="card-head"><h2>Semanas anteriores</h2></div>
          <ul className="past">
            {past.map((c) => {
              const p = weekProgress(store, c.week_start);
              const val = c.kind === 'abs' ? `${p.absReps}/${c.target_reps} reps · ${p.absSeconds}/${c.target_seconds} s` : c.metric === 'km' ? `${p.runKm}/${c.target_km} km` : `${p.runMin}/${c.target_minutes} min`;
              const hit = c.kind === 'abs' ? p.absReps >= c.target_reps && p.absSeconds >= c.target_seconds : c.metric === 'km' ? p.runKm >= c.target_km : p.runMin >= c.target_minutes;
              return <li key={c.id}><span>{c.kind === 'abs' ? 'ABS' : 'RUN'} · {br(c.week_start)}</span><b>{val}</b>{hit && <Icon name="trophy" size={16} title="Meta alcançada" />}</li>;
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function Deadline({ ws, today }) {
  const left = diffDays(today, addDays(ws, 6));
  return <span className="deadline">Até domingo, {br(addDays(ws, 6))} · {left === 0 ? 'último dia' : `faltam ${left} dia${left > 1 ? 's' : ''}`}</span>;
}

function AbsChallenge({ prog }) {
  const store = useStore();
  const c = prog.abs;
  const ws = store.now.weekStart;
  const exs = (c.details?.exercises || []).map((e) => BY_SLUG[e.slug]).filter(Boolean);
  const [slug, setSlug] = useState(exs[0]?.slug || '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(store.now.date);
  const [editing, setEditing] = useState(null);
  const ex = BY_SLUG[slug];
  const unit = ex?.unit === 'seconds' ? 'seconds' : 'reps';
  const repsLeft = Math.max(0, c.target_reps - prog.absReps);
  const secLeft = Math.max(0, c.target_seconds - prog.absSeconds);
  const conquered = repsLeft === 0 && secLeft === 0;
  const sessions = (c.details?.sessions || []).map((d) => DOW_SHORT[d]).join(', ');

  function add(n) {
    const v = Number(n ?? amount);
    if (!(v > 0)) return;
    const base = editing || { id: uid(), challenge_id: c.id };
    store.write('lm_challenge_entries', { ...base, date, exercise_slug: slug, reps: unit === 'reps' ? v : 0, seconds: unit === 'seconds' ? v : 0 });
    setAmount(''); setEditing(null);
  }

  return (
    <section className={`card abs-card ${conquered ? 'won' : ''}`}>
      <div className="flames" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="abs-head">
        <h2 className="fire-title"><Icon name="flame" size={26} /> ABS CHALLENGE</h2>
        <Deadline ws={ws} today={store.now.date} />
      </div>
      <div className="abs-counter">
        <div><span className="abs-big">{prog.absReps}</span><span className="abs-of">/{c.target_reps}</span><small>repetições</small></div>
        <div><span className="abs-big abs-big-sec">{prog.absSeconds}</span><span className="abs-of">/{c.target_seconds}</span><small>segundos</small></div>
      </div>
      <Bar value={prog.absReps} max={c.target_reps} tone="fire" label="Repetições" />
      <Bar value={prog.absSeconds} max={c.target_seconds} tone="ember" label="Segundos de estabilidade" />
      {conquered
        ? <p className="won-msg"><Icon name="trophy" /> Desafio conquistado! Core forte e consistência na semana.</p>
        : <p className="muted">Faltam <b>{repsLeft}</b> repetições e <b>{secLeft}</b> s. Sessões sugeridas: {sessions || 'distribua com descanso'}.</p>}
      {c.details?.rationale && <p className="small muted">{c.details.rationale}</p>}

      <div className="abs-form">
        <h3>{editing ? 'Editar registro' : 'Registrar'}</h3>
        <div className="chips">
          {exs.map((e) => <button key={e.slug} type="button" className={`chip-opt ${slug === e.slug ? 'on' : ''}`} aria-pressed={slug === e.slug} onClick={() => setSlug(e.slug)}>{e.name}<small>{e.unit === 'seconds' ? 'segundos' : 'repetições'}</small></button>)}
        </div>
        <div className="set-form">
          <label><span>{unit === 'seconds' ? 'Segundos' : 'Reps'}</span><input id="abs-amount" type="number" inputMode="numeric" min={1} max={unit === 'seconds' ? 3600 : 500} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <label><span>Dia</span><input id="abs-date" type="date" min={ws} max={addDays(ws, 6)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <button className="btn btn-fire" onClick={() => add()}>{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
        {!editing && (
          <div className="quick">
            {(unit === 'seconds' ? [20, 30, 45, 60] : [10, 15, 20, 25]).map((n) => <button key={n} className="btn btn-ghost" onClick={() => add(n)}>+{n}{unit === 'seconds' ? 's' : ''}</button>)}
          </div>
        )}
        <p className="small muted">Se sentir dor, pare. A meta não vale treinar com dor.</p>
      </div>

      {prog.absEntries.length > 0 && (
        <ul className="entries">
          {[...prog.absEntries].sort((a, b) => (a.date < b.date ? 1 : -1)).map((e) => (
            <li key={e.id}>
              <span>{DOW_SHORT[dow(e.date)]} {br(e.date)}</span>
              <span>{BY_SLUG[e.exercise_slug]?.name || 'Core'}</span>
              <b>{e.seconds ? `${e.seconds}s` : `${e.reps} reps`}</b>
              <button className="btn-icon" aria-label="Editar" onClick={() => { setEditing(e); setSlug(e.exercise_slug); setAmount(e.seconds || e.reps); setDate(e.date); }}><Icon name="edit" size={16} /></button>
              <button className="btn-icon" aria-label="Apagar" onClick={() => store.write('lm_challenge_entries', e, 'delete')}><Icon name="trash" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RunChallenge({ prog }) {
  const store = useStore();
  const c = prog.run;
  const ws = store.now.weekStart;
  const km = c.metric === 'km';
  const value = km ? prog.runKm : prog.runMin;
  const target = km ? Number(c.target_km) : c.target_minutes;
  const runs = store.runs.filter((r) => r.date >= ws && r.date <= addDays(ws, 6)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const [f, setF] = useState(null);

  function saveExtra() {
    const duration = Number(f.duration);
    if (!(duration > 0)) return;
    store.write('lm_runs', { id: uid(), date: f.date, run_type: 'livre', distance_km: f.distance === '' ? null : Number(f.distance), duration_min: duration, effort: Number(f.effort), completed: true });
    setF(null);
  }

  return (
    <section className="card">
      <div className="abs-head">
        <h2><Icon name="run" size={24} /> RUN CHALLENGE</h2>
        <Deadline ws={ws} today={store.now.date} />
      </div>
      <div className="big-num">{value}<small>/{target} {km ? 'km' : 'min'}</small></div>
      <Bar value={value} max={target} label="Progresso do RUN CHALLENGE" />
      {value >= target ? <p className="won-msg"><Icon name="trophy" /> Meta da semana alcançada!</p> : <p className="muted">Faltam {Math.round((target - value) * 10) / 10} {km ? 'km' : 'min'}. Não precisa compensar corrida perdida.</p>}
      {c.details?.rationale && <p className="small muted">{c.details.rationale}</p>}
      {runs.length > 0 && (
        <ul className="entries">
          {runs.map((r) => (
            <li key={r.id}><span>{DOW_SHORT[dow(r.date)]} {br(r.date)}</span><span>{r.run_type || 'corrida'}</span><b>{r.distance_km ? `${r.distance_km} km · ` : ''}{r.duration_min} min</b>{!r.completed && <small>não concluída</small>}</li>
          ))}
        </ul>
      )}
      {f ? (
        <div className="abs-form">
          <div className="set-form">
            <label><span>Dia</span><input id="xr-date" type="date" min={ws} max={addDays(ws, 6)} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
            <label><span>km</span><input id="xr-km" type="number" inputMode="decimal" min={0} step={0.1} value={f.distance} onChange={(e) => setF({ ...f, distance: e.target.value })} /></label>
            <label><span>min</span><input id="xr-min" type="number" inputMode="numeric" min={1} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} /></label>
            <label><span>Esforço</span><input id="xr-eff" type="number" min={1} max={10} value={f.effort} onChange={(e) => setF({ ...f, effort: e.target.value })} /></label>
          </div>
          <div className="row-end"><button className="btn btn-ghost" onClick={() => setF(null)}>Cancelar</button><button className="btn btn-red" onClick={saveExtra}>Salvar</button></div>
        </div>
      ) : <button className="btn btn-ghost" onClick={() => setF({ date: store.now.date, distance: '', duration: '', effort: 4 })}><Icon name="plus" /> Registrar corrida fora do plano</button>}
    </section>
  );
}
