import { useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { callGenerator } from '../lib/supabase.js';
import { records, weekProgress, activities } from '../lib/stats.js';
import { addDays, DOW_LONG, periodStats } from '@shared/dates.js';
import { Bar, Empty, Icon, Spinner, Stat } from '../components/ui.jsx';
import { DayStrip, Legend, PlanBadge, doneByDate } from '../components/plan.jsx';

export default function Home({ go, open }) {
  const store = useStore();
  const { current, now, profile } = store;
  const name = profile.display_name || 'Lucas';

  return (
    <div className="stack">
      <img className="cover" src={`${import.meta.env.BASE_URL}cover-wide.jpg`} alt="LUCAS MOVE" width="1200" height="632" />
      <section className="hero">
        <p className="eyebrow">{DOW_LONG[now.dow]}, {now.date.split('-').reverse().slice(0, 2).join('/')}</p>
        <h1 className="display">Bora, {name}.</h1>
        {current && <PlanBadge plan={current} />}
      </section>

      {!current ? <NoPlan /> : <PlanHome store={store} go={go} open={open} />}
    </div>
  );
}

function NoPlan() {
  const store = useStore();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const lastRun = store.schedRuns.find((r) => r.week_start === store.now.weekStart);
  async function generate() {
    setBusy(true); setErr(null);
    try { await callGenerator('initial'); await store.loadAll(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <section className="card">
      <Empty icon="calendar" title="Esta semana ainda não tem plano">
        {lastRun?.status === 'failed' && <p>A última tentativa falhou ({lastRun.error || 'erro desconhecido'}). O agendador tenta de novo automaticamente a cada hora.</p>}
        {!store.online && <p>Você está offline. O plano aparece quando a conexão voltar.</p>}
        {busy ? <Spinner label="Gerando a semana" /> : <button className="btn btn-red" disabled={!store.online} onClick={generate}>Gerar semana agora</button>}
        {err && <p className="error">{err}</p>}
      </Empty>
    </section>
  );
}

function PlanHome({ store, go, open }) {
  const { current, now } = store;
  const plan = current.plan;
  const weekEnd = addDays(now.weekStart, 6);
  const done = doneByDate(store, now.weekStart, weekEnd);
  const today = plan.days[now.dow];
  const todayDone = done[now.date] || new Set();
  const nextDay = plan.days.slice(now.dow + 1).find((d) => d.strength || d.run);
  const prog = weekProgress(store, now.weekStart);
  const st = periodStats(activities(store), now.weekStart, weekEnd);
  const plannedDays = plan.days.filter((d) => d.strength || d.run).length;
  const recs = records(store.sets, store.sessions).slice(0, 3);

  return (
    <>
      <section className="card card-today">
        <div className="card-head"><h2>Treino de hoje</h2><span className="muted">{DOW_LONG[now.dow]}</span></div>
        {!today.strength && !today.run && !today.abs && (
          <p className="rest">Dia de descanso. Recuperação também é treino.</p>
        )}
        {today.strength && (
          <TodayItem icon="dumbbell" title={today.strength.title} meta={`${today.strength.exercises.length} exercícios${plan.fixed ? '' : today.strength.focus === 'legs' ? ' · dia único de pernas' : ' · superiores'}`}
            done={todayDone.has('strength')} action={() => open({ day: today.day, kind: 'strength' })} legs={today.strength.focus === 'legs'} />
        )}
        {today.run && (
          <TodayItem icon="run" title={today.run.title} meta={`${today.run.duration_min} min${today.run.distance_km ? ` · ~${today.run.distance_km} km` : ''} · ${today.run.effort}`}
            done={todayDone.has('run')} action={() => open({ day: today.day, kind: 'run' })} />
        )}
        {today.abs && (
          <TodayItem icon="flame" title="Sessão do ABS CHALLENGE" meta="Registre repetições e segundos" done={todayDone.has('abs')} action={() => go('desafios')} fire />
        )}
      </section>

      <section className="card">
        <div className="card-head"><h2>Semana atual</h2><button className="btn-text" onClick={() => go('treinos')}>Ver plano <Icon name="chevron" size={16} /></button></div>
        <DayStrip plan={plan} done={done} today={now.date} onPick={() => go('treinos')} />
        <Legend />
        {plan.rationale && <p className="rationale">{plan.rationale}</p>}
      </section>

      <div className="grid2">
        <section className="card card-fire" onClick={() => go('desafios')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go('desafios')}>
          <div className="card-head"><h2 className="fire-title"><Icon name="flame" /> ABS</h2></div>
          {prog.abs ? (
            <>
              <div className="big-num">{prog.absReps}<small>/{prog.abs.target_reps} reps</small></div>
              <Bar value={prog.absReps} max={prog.abs.target_reps} tone="fire" label="Repetições do ABS CHALLENGE" />
              <div className="small muted">{prog.absSeconds}/{prog.abs.target_seconds} s de estabilidade</div>
            </>
          ) : <p className="muted">Sem desafio nesta semana.</p>}
        </section>
        <section className="card" onClick={() => go('desafios')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go('desafios')}>
          <div className="card-head"><h2><Icon name="run" /> RUN</h2></div>
          {prog.run ? (
            <>
              <div className="big-num">{prog.run.metric === 'km' ? prog.runKm : prog.runMin}<small>/{prog.run.metric === 'km' ? `${prog.run.target_km} km` : `${prog.run.target_minutes} min`}</small></div>
              <Bar value={prog.run.metric === 'km' ? prog.runKm : prog.runMin} max={prog.run.metric === 'km' ? Number(prog.run.target_km) : prog.run.target_minutes} label="Progresso do RUN CHALLENGE" />
            </>
          ) : <p className="muted">Sem corrida nesta semana.</p>}
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h2>Frequência da semana</h2></div>
        <div className="stats-row">
          <Stat label="dias ativos" value={st.activeDays} unit={`/${plannedDays}`} />
          <Stat label="sessões concluídas" value={st.sessions} />
          <Stat label="próximo treino" value={nextDay ? DOW_LONG[nextDay.day].slice(0, 3) : '—'} hint={nextDay ? (nextDay.strength?.title || nextDay.run?.title) : 'Semana encerrada'} />
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h2><Icon name="trophy" /> Recordes</h2>{recs.length > 0 && <button className="btn-text" onClick={() => go('historico')}>Todos</button>}</div>
        {recs.length === 0 ? <p className="muted">Os recordes aparecem quando você registrar séries com carga.</p> : (
          <ul className="records">
            {recs.map((r) => (
              <li key={r.slug}><span>{r.name}</span><b>{r.maxLoad} kg × {r.maxLoadReps}</b>{r.e1rm && <small>1RM estimado {r.e1rm} kg</small>}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function TodayItem({ icon, title, meta, done, action, legs, fire }) {
  return (
    <div className={`today-item ${legs ? 'legs' : ''} ${fire ? 'fire' : ''}`}>
      <span className="today-icon"><Icon name={icon} size={22} /></span>
      <div className="today-text"><b>{title}</b><small>{meta}</small></div>
      {done ? <span className="chip chip-ok"><Icon name="check" size={14} /> Feito</span>
        : <button className="btn btn-red" onClick={action}><Icon name="play" size={16} /> Iniciar</button>}
    </div>
  );
}
