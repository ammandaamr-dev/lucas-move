import { useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { BY_SLUG } from '@shared/catalog.js';
import { doseText } from '@shared/engine.js';
import { addDays, DOW_LONG } from '@shared/dates.js';
import { Empty, Icon, MoveIcon } from '../components/ui.jsx';
import { DayStrip, Legend, PlanBadge, doneByDate } from '../components/plan.jsx';

export default function Workouts({ open }) {
  const store = useStore();
  const plans = store.plans;
  const [planId, setPlanId] = useState(store.current?.id || plans[0]?.id);
  const row = plans.find((p) => p.id === planId) || store.current || plans[0];
  const isCurrent = row && store.current && row.id === store.current.id;
  const [day, setDay] = useState(isCurrent ? store.now.dow : 0);

  if (!row) return <div className="stack"><h1 className="display">Treinos</h1><section className="card"><Empty icon="dumbbell" title="Nenhum plano publicado ainda">A primeira semana aparece aqui assim que for gerada.</Empty></section></div>;

  const plan = row.plan;
  const done = doneByDate(store, row.week_start, addDays(row.week_start, 6));
  const d = plan.days[day];

  return (
    <div className="stack">
      <div className="title-row">
        <h1 className="display">Treinos</h1>
        <select aria-label="Semana" value={row.id} onChange={(e) => { setPlanId(e.target.value); setDay(0); }}>
          {plans.map((p) => <option key={p.id} value={p.id}>Semana de {p.week_start.split('-').reverse().slice(0, 2).join('/')}{p.status === 'active' ? ' (atual)' : ''}</option>)}
        </select>
      </div>
      <PlanBadge plan={row} />
      {plan.headline && <p className="lead">{plan.headline}</p>}
      <DayStrip plan={plan} done={done} today={store.now.date} selected={day} onPick={setDay} />
      <Legend />

      <section className="card">
        <div className="card-head"><h2>{DOW_LONG[day]}</h2><span className="muted">{d.date.split('-').reverse().slice(0, 2).join('/')}</span></div>
        {!d.strength && !d.run && !d.abs && <p className="rest">Descanso. Caminhada leve ou mobilidade são bem-vindas se quiser se mexer.</p>}

        {d.strength && (
          <div className="block">
            <div className={`block-head ${d.strength.focus === 'legs' ? 'legs' : ''}`}>
              <Icon name="dumbbell" /><h3>{d.strength.title}</h3>
              {d.strength.focus === 'legs' && !plan.fixed && <span className="chip chip-red">Dia único de pernas</span>}
            </div>
            <details className="warmup"><summary>Aquecimento</summary><ul>{d.strength.warmup.map((w) => <li key={w}>{w}</li>)}</ul></details>
            <ol className="ex-list">
              {d.strength.exercises.map((ex) => <ExerciseRow key={ex.slug} ex={ex} />)}
            </ol>
            {isCurrent && <button className="btn btn-red btn-block" onClick={() => open({ day, kind: 'strength', planId: row.id })}><Icon name="play" /> {done[d.date]?.has('strength') ? 'Abrir treino concluído' : 'Iniciar treino'}</button>}
          </div>
        )}

        {d.run && (
          <div className="block">
            <div className="block-head"><Icon name="run" /><h3>{d.run.title}</h3></div>
            <dl className="kv">
              <div><dt>Duração</dt><dd>{d.run.duration_min} min</dd></div>
              <div><dt>Distância</dt><dd>{d.run.distance_km ? `~${d.run.distance_km} km` : 'Livre, guie-se pelo esforço'}</dd></div>
              <div><dt>Esforço</dt><dd>{d.run.effort}</dd></div>
            </dl>
            <p><b>Aquecimento:</b> {d.run.warmup}</p>
            <ul>{d.run.main.map((m) => <li key={m}>{m}</li>)}</ul>
            <p><b>Volta à calma:</b> {d.run.cooldown}</p>
            {isCurrent && <button className="btn btn-red btn-block" onClick={() => open({ day, kind: 'run', planId: row.id })}><Icon name="run" /> Registrar corrida</button>}
          </div>
        )}

        {d.abs && (
          <div className="block block-fire">
            <div className="block-head"><Icon name="flame" /><h3>Sessão do ABS CHALLENGE</h3></div>
            <p className="muted">Faça uma parte da meta semanal hoje. Registre na aba Desafios.</p>
          </div>
        )}
      </section>

      {plan.fixes?.length > 0 && (
        <details className="card small"><summary>Ajustes automáticos de segurança ({plan.fixes.length})</summary><ul>{plan.fixes.map((f) => <li key={f}>{f}</li>)}</ul></details>
      )}
    </div>
  );
}

export function ExerciseRow({ ex }) {
  const c = BY_SLUG[ex.slug];
  return (
    <li className="ex">
      <details>
        <summary>
          <span className="ex-name">{c?.name || ex.slug}</span>
          <span className="ex-dose">{doseText(ex)}{ex.rir != null ? ` · RIR ${ex.rir}` : ''} · descanso {ex.rest_s}s</span>
          {c?.region !== 'core' && <span className="ex-load">{ex.load_kg != null ? `${ex.load_kg} kg` : ex.rir != null ? 'carga por RIR' : 'carga livre'}</span>}
        </summary>
        {c && <ExerciseInfo c={c} note={ex.note} />}
      </details>
      {ex.obs && <p className="note">{ex.obs}</p>}
    </li>
  );
}

export function ExerciseInfo({ c, note }) {
  const alt = BY_SLUG[c.alternative];
  return (
    <div className="ex-info">
      <div className="ex-media">
        {c.media ? <img src={c.media.url} alt={`Demonstração: ${c.name}`} /> : <MoveIcon pattern={c.pattern} />}
        <small>{c.media ? c.media.credit : 'Demonstração em texto. Imagem com licença ainda não cadastrada.'}</small>
      </div>
      <div>
        {note && <p className="note">{note}</p>}
        <h4>Como fazer</h4>
        <ul>{c.cues.map((x) => <li key={x}>{x}</li>)}</ul>
        <h4>Erros comuns</h4>
        <ul>{c.errors.map((x) => <li key={x}>{x}</li>)}</ul>
        {alt && <p className="small"><b>Alternativa:</b> {alt.name}</p>}
      </div>
    </div>
  );
}
