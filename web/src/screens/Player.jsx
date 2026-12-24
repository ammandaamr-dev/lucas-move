import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, uid } from '../lib/store.jsx';
import { BY_SLUG, estimate1RM } from '@shared/catalog.js';
import { doseText, parseRange } from '@shared/engine.js';
import { DOW_LONG } from '@shared/dates.js';
import { Icon } from '../components/ui.jsx';
import { ExerciseInfo } from './Workouts.jsx';

export default function Player({ day, kind, planId, onClose }) {
  const store = useStore();
  const row = store.plans.find((p) => p.id === planId) || store.current;
  const d = row.plan.days[day];
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', esc); };
  }, [onClose]);

  return (
    <div className="player" role="dialog" aria-modal="true" aria-label="Treino">
      <header className="player-head">
        <button className="btn-icon" aria-label="Fechar" onClick={onClose}><Icon name="back" /></button>
        <div><p className="eyebrow">{DOW_LONG[day]}</p><h2>{kind === 'run' ? d.run.title : d.strength.title}</h2></div>
      </header>
      <div className="player-body">
        {kind === 'run' ? <RunLog row={row} d={d} onClose={onClose} /> : <StrengthLog row={row} d={d} onClose={onClose} />}
      </div>
    </div>
  );
}

function StrengthLog({ row, d, onClose }) {
  const store = useStore();
  const existing = store.sessions.find((s) => s.kind === 'strength' && s.date === d.date && s.plan_id === row.id);
  const [sessionId] = useState(existing?.id || uid());
  const session = store.sessions.find((s) => s.id === sessionId);
  const [pain, setPain] = useState(false);
  const [notes, setNotes] = useState(session?.notes || '');
  const [rest, setRest] = useState(null); // {until, total}

  const ensureSession = (patch = {}) => (session && !Object.keys(patch).length ? session : store.write('lm_sessions', {
    ...(session || { id: sessionId, plan_id: row.id, date: d.date, kind: 'strength', day_index: d.day, title: d.strength.title, status: 'in_progress', started_at: new Date().toISOString() }),
    ...patch,
  }));

  const mySets = store.sets.filter((s) => s.session_id === sessionId);
  const completed = session?.status === 'completed';

  function finish() {
    ensureSession({ status: 'completed', completed_at: new Date().toISOString(), notes: notes || null });
    onClose();
  }

  return (
    <>
      {completed && <p className="note"><Icon name="check" /> Treino concluído. Você ainda pode corrigir registros.</p>}
      <details className="warmup"><summary>Aquecimento</summary><ul>{d.strength.warmup.map((w) => <li key={w}>{w}</li>)}</ul></details>
      {d.strength.exercises.map((ex, i) => (
        <ExerciseLog key={ex.slug} n={i + 1} ex={ex} sets={mySets} ensureSession={ensureSession} onRest={(s) => setRest({ until: Date.now() + s * 1000, total: s })} />
      ))}

      <section className="card">
        <label className="field"><span>Observações do treino</span><textarea id="session-notes" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} /></label>
        <button className="btn btn-ghost btn-block" onClick={() => { setPain(true); ensureSession({ pain_flag: true }); }}><Icon name="alert" /> Senti dor aguda</button>
        <button className="btn btn-red btn-block" onClick={finish} disabled={!mySets.length}>{completed ? 'Salvar' : 'Finalizar treino'}</button>
        {!mySets.length && <p className="muted small">Registre pelo menos uma série para finalizar.</p>}
      </section>

      {pain && (
        <div className="alert-pain" role="alertdialog" aria-labelledby="pain-t">
          <h3 id="pain-t"><Icon name="alert" /> Pare o exercício agora</h3>
          <p>Dor aguda não é para ser treinada. Interrompa o treino, não force a região e procure avaliação de um médico ou fisioterapeuta se a dor persistir ou for forte.</p>
          <p className="small">Registramos dor nesta sessão. A próxima semana não vai aumentar cargas nem volume.</p>
          <button className="btn btn-red" onClick={() => setPain(false)}>Entendi</button>
        </div>
      )}
      {rest && <RestTimer rest={rest} onDone={() => setRest(null)} onAdd={(s) => setRest((r) => ({ ...r, until: r.until + s * 1000, total: r.total + s }))} />}
    </>
  );
}

function ExerciseLog({ n, ex, sets, ensureSession, onRest }) {
  const store = useStore();
  const [slug, setSlug] = useState(ex.slug);
  const c = BY_SLUG[slug];
  const alt = BY_SLUG[BY_SLUG[ex.slug]?.alternative];
  const mine = sets.filter((s) => s.exercise_slug === slug).sort((a, b) => a.set_number - b.set_number);
  const [, top] = parseRange(ex.reps);
  const pyr = Array.isArray(ex.pyramid) && ex.pyramid.length ? ex.pyramid : null;
  const timed = ex.unit === 'seconds' && c.unit === 'seconds'; // o tempo vai no campo de repetições, em segundos
  const targetFor = (i) => (pyr ? pyr[Math.min(i, pyr.length - 1)] : i < (ex.warmup_sets || 0) ? ex.warmup_reps : top);
  const lastLoad = useMemo(() => {
    const prev = store.sets.filter((s) => s.exercise_slug === slug && s.load_kg != null).sort((a, b) => (a.logged_at < b.logged_at ? 1 : -1))[0];
    return prev?.load_kg ?? null;
  }, [store.sets, slug]);
  const [form, setForm] = useState({ load: ex.load_kg ?? lastLoad ?? '', reps: targetFor(mine.length) ?? '', rir: ex.rir ?? 2 });
  const [editing, setEditing] = useState(null);

  function log() {
    const reps = Number(form.reps);
    if (!(reps >= 0)) return;
    const sess = ensureSession();
    const base = editing || { id: uid(), set_number: mine.length + 1 };
    store.write('lm_set_logs', {
      ...base, session_id: sess.id, exercise_slug: slug,
      load_kg: form.load === '' ? null : Number(form.load), reps, rir: form.rir === '' ? null : Number(form.rir), completed: true, logged_at: base.logged_at || new Date().toISOString(),
    });
    if (!editing && mine.length + 1 < ex.sets + 3) onRest(ex.rest_s);
    if (!editing) setForm((f) => ({ ...f, reps: targetFor(mine.length + 1) ?? f.reps }));
    setEditing(null);
  }

  const doneAll = mine.length >= ex.sets;
  const best = mine.reduce((a, s) => Math.max(a, estimate1RM(Number(s.load_kg), s.reps) || 0), 0);

  return (
    <section className={`card ex-log ${doneAll ? 'ex-done' : ''}`}>
      <div className="card-head">
        <h3><span className="ex-n">{n}</span> {c.name}</h3>
        {doneAll && <span className="chip chip-ok"><Icon name="check" size={14} /> Concluído</span>}
      </div>
      {pyr && (
        <p className="pyramid" aria-label={`Pirâmide de ${pyr.join(', ')} repetições`}>
          {pyr.map((r, i) => <span key={i} className={i < mine.length ? 'done' : i === mine.length ? 'next' : ''}>{r}</span>)}
          <small>{pyr.at(-1) > Math.min(...pyr) ? 'Suba a carga até a série mais pesada e depois volte a diminuir' : 'Suba a carga a cada série'}</small>
        </p>
      )}
      <p className="ex-target">{doseText(ex)}{ex.unit === 'seconds' ? '' : ' reps'}{ex.rir != null ? ` · RIR ${ex.rir}` : ''} · descanso {ex.rest_s}s{ex.load_kg != null ? ` · ${ex.load_kg} kg sugeridos` : c.region === 'core' ? '' : ex.rir != null ? ' · carga por RIR' : ' · carga livre'}</p>
      {ex.obs && <p className="note">{ex.obs}</p>}
      <details><summary>Técnica, erros comuns e alternativa</summary><ExerciseInfo c={c} note={ex.note} /></details>
      {alt && (
        <button className="btn-text small" onClick={() => setSlug(slug === ex.slug ? alt.slug : ex.slug)}>
          <Icon name="swap" size={16} /> {slug === ex.slug ? `Trocar por ${alt.name}` : `Voltar para ${BY_SLUG[ex.slug].name}`}
        </button>
      )}

      {mine.length > 0 && (
        <table className="sets">
          <thead><tr><th>Série</th><th>kg</th><th>{timed ? 'Seg.' : 'Reps'}</th><th>RIR</th><th /></tr></thead>
          <tbody>
            {mine.map((s) => (
              <tr key={s.id}>
                <td>{s.set_number}</td><td>{s.load_kg ?? '—'}</td><td>{s.reps}</td><td>{s.rir ?? '—'}</td>
                <td className="row-actions">
                  <button className="btn-icon" aria-label={`Editar série ${s.set_number}`} onClick={() => { setEditing(s); setForm({ load: s.load_kg ?? '', reps: s.reps, rir: s.rir ?? '' }); }}><Icon name="edit" size={16} /></button>
                  <button className="btn-icon" aria-label={`Apagar série ${s.set_number}`} onClick={() => store.write('lm_set_logs', s, 'delete')}><Icon name="trash" size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {best > 0 && <p className="small muted">1RM estimado hoje: {best} kg (estimativa, sem teste máximo)</p>}

      <div className="set-form">
        <label><span>kg</span><input id={`load-${ex.slug}`} type="number" inputMode="decimal" min={0} step={0.5} value={form.load} onChange={(e) => setForm({ ...form, load: e.target.value })} /></label>
        <label><span>{timed ? 'Segundos' : 'Reps'}</span><input id={`reps-${ex.slug}`} type="number" inputMode="numeric" min={0} max={200} value={form.reps} onChange={(e) => setForm({ ...form, reps: e.target.value })} /></label>
        <label><span>RIR</span>
          <select id={`rir-${ex.slug}`} value={form.rir} onChange={(e) => setForm({ ...form, rir: e.target.value })}>
            {[0, 1, 2, 3, 4, 5].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <button className="btn btn-red" onClick={log} aria-label={editing ? 'Salvar série' : `Registrar série ${mine.length + 1}`}><Icon name="check" /> {editing ? 'Salvar' : `Série ${mine.length + 1}`}</button>
      </div>
      <p className="small muted">RIR = repetições que ainda sobravam. Não precisa ir até a falha.</p>
    </section>
  );
}

function RestTimer({ rest, onDone, onAdd }) {
  const [now, setNow] = useState(Date.now());
  const fired = useRef(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((rest.until - now) / 1000));
  useEffect(() => {
    if (left === 0 && !fired.current) { fired.current = true; try { navigator.vibrate?.([200, 100, 200]); } catch { /* sem vibração */ } }
  }, [left]);
  const pct = 100 - (left / rest.total) * 100;
  return (
    <div className="rest-timer" role="timer" aria-live="polite">
      <div className="rest-bar" style={{ width: `${pct}%` }} />
      <Icon name="timer" />
      <b>{left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Bora!'}</b>
      <span>{left > 0 ? 'descanso' : 'próxima série'}</span>
      <button className="btn btn-ghost" onClick={() => onAdd(15)}>+15s</button>
      <button className="btn btn-ghost" onClick={onDone}>{left > 0 ? 'Pular' : 'Fechar'}</button>
    </div>
  );
}

function RunLog({ row, d, onClose }) {
  const store = useStore();
  const session = store.sessions.find((s) => s.kind === 'run' && s.date === d.date && s.plan_id === row.id);
  const run = session ? store.runs.find((r) => r.session_id === session.id) : null;
  const [f, setF] = useState({
    distance: run?.distance_km ?? '', duration: run?.duration_min ?? d.run.duration_min, effort: run?.effort ?? 4,
    completed: run ? run.completed : true, notes: run?.notes || '',
  });
  const [err, setErr] = useState(null);

  function save() {
    const duration = Number(f.duration);
    if (!(duration > 0)) { setErr('Informe a duração em minutos.'); return; }
    const sid = session?.id || uid();
    store.write('lm_sessions', {
      ...(session || { id: sid, plan_id: row.id, date: d.date, kind: 'run', day_index: d.day, title: d.run.title, started_at: new Date().toISOString() }),
      status: f.completed ? 'completed' : 'in_progress', completed_at: f.completed ? new Date().toISOString() : null,
    });
    store.write('lm_runs', {
      ...(run || { id: uid() }), session_id: sid, date: d.date, run_type: d.run.type,
      distance_km: f.distance === '' ? null : Number(f.distance), duration_min: duration, effort: Number(f.effort), completed: f.completed, notes: f.notes || null,
    });
    onClose();
  }

  return (
    <section className="card">
      <dl className="kv">
        <div><dt>Planejado</dt><dd>{d.run.duration_min} min{d.run.distance_km ? ` · ~${d.run.distance_km} km` : ''}</dd></div>
        <div><dt>Esforço</dt><dd>{d.run.effort}</dd></div>
      </dl>
      <p><b>Aquecimento:</b> {d.run.warmup}</p>
      <ul>{d.run.main.map((m) => <li key={m}>{m}</li>)}</ul>
      <p><b>Volta à calma:</b> {d.run.cooldown}</p>
      <div className="grid2">
        <label className="field"><span>Distância (km)</span><input id="run-km" type="number" inputMode="decimal" min={0} step={0.1} value={f.distance} onChange={(e) => setF({ ...f, distance: e.target.value })} placeholder="opcional" /></label>
        <label className="field"><span>Duração (min)</span><input id="run-min" type="number" inputMode="decimal" min={1} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} /></label>
      </div>
      <label className="field"><span>Esforço percebido: <b>{f.effort}/10</b></span><input id="run-effort" type="range" min={1} max={10} value={f.effort} onChange={(e) => setF({ ...f, effort: e.target.value })} /></label>
      <label className="check"><input id="run-done" type="checkbox" checked={f.completed} onChange={(e) => setF({ ...f, completed: e.target.checked })} /> Sessão concluída</label>
      <label className="field"><span>Observações</span><textarea id="run-notes" maxLength={1000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      {err && <p className="error">{err}</p>}
      <p className="small muted">Corrida perdida não precisa ser compensada. Siga a semana normalmente.</p>
      <button className="btn btn-red btn-block" onClick={save}>Salvar corrida</button>
    </section>
  );
}
