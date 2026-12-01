import { useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { callGenerator } from '../lib/supabase.js';
import { EQUIPMENT, EXERCISES, hasEquipment } from '@shared/catalog.js';
import { DOW_LONG, DOW_SHORT, isValidTimeZone } from '@shared/dates.js';
import { Icon, Logo, Spinner } from '../components/ui.jsx';

const MAIN_LIFTS = ['agachamento-livre', 'leg-press', 'agachamento-goblet', 'supino-reto', 'supino-halteres', 'levantamento-terra', 'terra-romeno', 'remada-curvada', 'remada-unilateral', 'desenvolvimento-barra', 'desenvolvimento-halteres', 'barra-fixa', 'puxada-frente'];
const STEPS = ['Você', 'Agenda', 'Equipamentos', 'Cargas', 'Corrida', 'Core', 'Saúde'];

export function profileFormDefaults(p = {}) {
  return {
    display_name: p.display_name || '',
    age: p.age ?? '',
    experience: p.experience || '',
    timezone: p.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
    available_days: p.available_days || [],
    leg_day: p.leg_day ?? null,
    split_pref: p.split_pref || 'auto',
    session_minutes: p.session_minutes || 60,
    equipment: p.equipment || [],
    current_lifts: p.current_lifts || [],
    run_history: p.run_history || '',
    weekly_km: p.weekly_km ?? '',
    weekly_run_minutes: p.weekly_run_minutes ?? '',
    run_goal: p.run_goal || '',
    abs_baseline: p.abs_baseline || {},
    pain: p.pain || '',
    injuries: p.injuries || '',
    restrictions: p.restrictions || '',
  };
}

export function toRow(f) {
  const num = (v) => (v === '' || v == null ? null : Number(v));
  return {
    ...f,
    age: num(f.age),
    weekly_km: num(f.weekly_km),
    weekly_run_minutes: num(f.weekly_run_minutes),
    session_minutes: num(f.session_minutes),
    available_days: [...f.available_days].sort((a, b) => a - b),
    current_lifts: f.current_lifts.filter((l) => l.slug && Number(l.load_kg) > 0).map((l) => ({ slug: l.slug, load_kg: Number(l.load_kg), reps: num(l.reps) })),
    abs_baseline: Object.fromEntries(Object.entries(f.abs_baseline).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, Number(v)])),
  };
}

export function stepErrors(step, f) {
  const e = [];
  if (step === 0) {
    if (!f.experience) e.push('Escolha a experiência de musculação.');
    if (f.age !== '' && (f.age < 13 || f.age > 100)) e.push('Idade entre 13 e 100.');
    if (!isValidTimeZone(f.timezone)) e.push('Fuso horário inválido.');
  }
  if (step === 1) {
    if (!f.available_days.length) e.push('Marque pelo menos um dia disponível.');
    if (f.leg_day == null || !f.available_days.includes(f.leg_day)) e.push('Escolha o dia de pernas entre os dias disponíveis.');
  }
  if (step === 4 && !f.run_history) e.push('Conte seu histórico de corrida.');
  return e;
}

export default function Onboarding() {
  const store = useStore();
  const [f, setF] = useState(() => profileFormDefaults(store.profile || {}));
  const [step, setStep] = useState(0);
  const [errs, setErrs] = useState([]);
  const [busy, setBusy] = useState(null);

  const next = () => {
    const e = stepErrors(step, f);
    setErrs(e);
    if (!e.length) { setStep(step + 1); window.scrollTo(0, 0); }
  };

  async function finish() {
    for (let s = 0; s < STEPS.length; s++) {
      const e = stepErrors(s, f);
      if (e.length) { setStep(s); setErrs(e); return; }
    }
    setBusy('Salvando seu perfil');
    try {
      await store.saveProfile({ ...toRow(f), onboarded: true });
      setBusy('Montando sua primeira semana');
      try { await callGenerator('initial'); } catch { /* o app mostra o estado e permite tentar de novo */ }
      await store.loadAll();
    } catch (e) {
      setErrs([e.message]);
      setBusy(null);
    }
  }

  if (busy) return <div className="boot"><Logo /><Spinner label={busy} /></div>;

  return (
    <div className="onboarding">
      <header className="ob-head">
        <Logo small />
        <p className="eyebrow">Perfil inicial · passo {step + 1} de {STEPS.length}</p>
        <ol className="steps" aria-label="Etapas">
          {STEPS.map((s, i) => <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>{s}</li>)}
        </ol>
      </header>

      <div className="ob-body">
        <section className="card">
          <ProfileStep step={step} f={f} setF={setF} />
          {errs.length > 0 && <ul className="error" role="alert">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="row-end">
            {step > 0 && <button className="btn btn-ghost" onClick={() => { setErrs([]); setStep(step - 1); }}>Voltar</button>}
            {step < STEPS.length - 1 ? <button className="btn btn-red" onClick={next}>Continuar</button> : <button className="btn btn-red" onClick={finish}>Gerar minha semana</button>}
          </div>
        </section>
        <DemoWeek />
      </div>
    </div>
  );
}

export function ProfileStep({ step, f, setF }) {
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (k, v) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));

  if (step === 0) return (
    <div className="form">
      <h2>Sobre você</h2>
      <label className="field"><span>Como quer ser chamado</span><input id="pf-name" value={f.display_name} maxLength={60} onChange={(e) => set('display_name', e.target.value)} placeholder="Lucas" /></label>
      <label className="field"><span>Idade</span><input id="pf-age" type="number" inputMode="numeric" min={13} max={100} value={f.age} onChange={(e) => set('age', e.target.value)} /></label>
      <fieldset className="field"><legend>Experiência de musculação</legend>
        <div className="chips">
          {[['iniciante', 'Iniciante', 'menos de 1 ano'], ['intermediario', 'Intermediário', '1 a 3 anos consistentes'], ['avancado', 'Avançado', 'mais de 3 anos, técnica sólida']].map(([v, l, d]) => (
            <button type="button" key={v} className={`chip-opt ${f.experience === v ? 'on' : ''}`} aria-pressed={f.experience === v} onClick={() => set('experience', v)}><b>{l}</b><small>{d}</small></button>
          ))}
        </div>
      </fieldset>
      <label className="field"><span>Fuso horário (a semana renova segunda 00h neste fuso)</span><input id="pf-tz" value={f.timezone} onChange={(e) => set('timezone', e.target.value)} /></label>
    </div>
  );

  if (step === 1) return (
    <div className="form">
      <h2>Agenda</h2>
      <fieldset className="field"><legend>Dias disponíveis para treinar</legend>
        <div className="chips">
          {DOW_SHORT.map((d, i) => <button type="button" key={d} className={`chip-day ${f.available_days.includes(i) ? 'on' : ''}`} aria-pressed={f.available_days.includes(i)} onClick={() => toggle('available_days', i)}>{d}</button>)}
        </div>
      </fieldset>
      <fieldset className="field"><legend>Dia de pernas (um único dia por semana)</legend>
        {f.available_days.length === 0 ? <p className="muted">Marque os dias disponíveis primeiro.</p> : (
          <div className="chips">
            {[...f.available_days].sort((a, b) => a - b).map((i) => <button type="button" key={i} className={`chip-day ${f.leg_day === i ? 'on' : ''}`} aria-pressed={f.leg_day === i} onClick={() => set('leg_day', i)}>{DOW_LONG[i]}</button>)}
          </div>
        )}
        <p className="muted small">Todo o treino de quadríceps, posteriores, glúteos e panturrilhas fica nesse dia. Corridas não contam como treino de pernas.</p>
      </fieldset>
      <label className="field"><span>Divisão preferida para os dias de superiores</span>
        <select id="pf-split" value={f.split_pref} onChange={(e) => set('split_pref', e.target.value)}>
          <option value="auto">Deixar o app escolher</option>
          <option value="upper_ab">Superiores A / B</option>
          <option value="push_pull">Empurrar / Puxar</option>
          <option value="full_upper">Superiores completo</option>
        </select>
      </label>
      <label className="field"><span>Duração de cada treino: <b>{f.session_minutes} min</b></span>
        <input id="pf-min" type="range" min={30} max={120} step={5} value={f.session_minutes} onChange={(e) => set('session_minutes', Number(e.target.value))} />
      </label>
    </div>
  );

  if (step === 2) return (
    <div className="form">
      <h2>Equipamentos</h2>
      <p className="muted">Exercícios com peso do corpo entram sempre. Marque o que você tem acesso.</p>
      <div className="chips">
        {Object.entries(EQUIPMENT).map(([k, l]) => <button type="button" key={k} className={`chip-opt ${f.equipment.includes(k) ? 'on' : ''}`} aria-pressed={f.equipment.includes(k)} onClick={() => toggle('equipment', k)}>{l}</button>)}
      </div>
    </div>
  );

  if (step === 3) {
    const options = MAIN_LIFTS.filter((s) => hasEquipment(EXERCISES.find((e) => e.slug === s), f.equipment));
    const lifts = f.current_lifts;
    const upd = (i, k, v) => set('current_lifts', lifts.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
    return (
      <div className="form">
        <h2>Cargas e repetições atuais</h2>
        <p className="muted">Opcional. Informe só o que você faz hoje com boa técnica, sem testar máximo. Sem esses dados, o app orienta pela sensação de esforço (RIR) e não prescreve carga.</p>
        {lifts.map((l, i) => (
          <div className="lift-row" key={i}>
            <select aria-label="Exercício" value={l.slug} onChange={(e) => upd(i, 'slug', e.target.value)}>
              <option value="">Exercício…</option>
              {options.map((s) => <option key={s} value={s}>{EXERCISES.find((e) => e.slug === s).name}</option>)}
            </select>
            <input aria-label="Carga em kg" type="number" inputMode="decimal" min={0} step={0.5} placeholder="kg" value={l.load_kg} onChange={(e) => upd(i, 'load_kg', e.target.value)} />
            <input aria-label="Repetições" type="number" inputMode="numeric" min={1} max={30} placeholder="reps" value={l.reps ?? ''} onChange={(e) => upd(i, 'reps', e.target.value)} />
            <button type="button" className="btn-icon" aria-label="Remover" onClick={() => set('current_lifts', lifts.filter((_, j) => j !== i))}><Icon name="trash" /></button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => set('current_lifts', [...lifts, { slug: '', load_kg: '', reps: '' }])}><Icon name="plus" /> Adicionar exercício</button>
      </div>
    );
  }

  if (step === 4) return (
    <div className="form">
      <h2>Corrida</h2>
      <fieldset className="field"><legend>Histórico de corrida</legend>
        <div className="chips">
          {[['nunca', 'Não corro'], ['iniciante', 'Comecei há pouco'], ['regular', 'Corro com regularidade'], ['experiente', 'Corro há anos']].map(([v, l]) => (
            <button type="button" key={v} className={`chip-opt ${f.run_history === v ? 'on' : ''}`} aria-pressed={f.run_history === v} onClick={() => set('run_history', v)}>{l}</button>
          ))}
        </div>
      </fieldset>
      <div className="grid2">
        <label className="field"><span>Distância semanal atual (km)</span><input id="pf-km" type="number" inputMode="decimal" min={0} step={0.5} value={f.weekly_km} onChange={(e) => set('weekly_km', e.target.value)} /></label>
        <label className="field"><span>Minutos de corrida por semana</span><input id="pf-runmin" type="number" inputMode="numeric" min={0} value={f.weekly_run_minutes} onChange={(e) => set('weekly_run_minutes', e.target.value)} /></label>
      </div>
      <label className="field"><span>Objetivo de corrida</span><input id="pf-goal" value={f.run_goal} maxLength={300} onChange={(e) => set('run_goal', e.target.value)} placeholder="Ex.: melhorar o condicionamento, correr 30 min sem parar…" /></label>
    </div>
  );

  if (step === 5) {
    const b = f.abs_baseline;
    const setB = (k, v) => set('abs_baseline', { ...b, [k]: v });
    return (
      <div className="form">
        <h2>Core</h2>
        <p className="muted">Opcional, para calibrar o ABS CHALLENGE. Sem dados, a primeira meta é conservadora.</p>
        <div className="grid2">
          <label className="field"><span>Abdominais seguidos com boa técnica</span><input id="pf-crunch" type="number" inputMode="numeric" min={0} max={300} value={b.crunch_reps ?? ''} onChange={(e) => setB('crunch_reps', e.target.value)} /></label>
          <label className="field"><span>Prancha (segundos)</span><input id="pf-plank" type="number" inputMode="numeric" min={0} max={900} value={b.plank_seconds ?? ''} onChange={(e) => setB('plank_seconds', e.target.value)} /></label>
        </div>
      </div>
    );
  }

  return (
    <div className="form">
      <h2>Saúde</h2>
      <label className="field"><span>Dores atuais</span><textarea id="pf-pain" maxLength={500} value={f.pain} onChange={(e) => set('pain', e.target.value)} placeholder="Ex.: incômodo no ombro direito ao empurrar acima da cabeça" /></label>
      <label className="field"><span>Lesões (atuais ou passadas)</span><textarea id="pf-inj" maxLength={500} value={f.injuries} onChange={(e) => set('injuries', e.target.value)} /></label>
      <label className="field"><span>Restrições (médicas ou de movimento)</span><textarea id="pf-res" maxLength={500} value={f.restrictions} onChange={(e) => set('restrictions', e.target.value)} /></label>
      <p className="note"><Icon name="alert" /> O LUCAS MOVE não substitui avaliação médica ou de um profissional de educação física. Com dor aguda, interrompa o treino e procure avaliação.</p>
    </div>
  );
}

function DemoWeek() {
  return (
    <aside className="card demo" aria-label="Exemplo de semana (demonstração)">
      <span className="demo-tag">EXEMPLO · DEMONSTRAÇÃO</span>
      <h3>Como fica uma semana</h3>
      <p className="muted small">Ilustração do formato. Não são as suas metas: o plano real é montado com as suas respostas.</p>
      <ul className="demo-list">
        <li><b>Seg</b> Superiores A · supino, remada, desenvolvimento</li>
        <li><b>Ter</b> Corrida leve · esforço 3–4/10</li>
        <li><b>Qua</b> Pernas · agachamento, terra romeno, flexora, panturrilha</li>
        <li><b>Sex</b> Superiores B · puxada, inclinado, rosca</li>
        <li><b>Sáb</b> Resistência · ritmo constante</li>
      </ul>
      <div className="demo-abs">
        <span>ABS CHALLENGE</span>
        <div className="bar bar-fire"><div className="bar-fill" style={{ width: '60%' }} /></div>
        <small>Exemplo visual: 240/400 repetições</small>
      </div>
    </aside>
  );
}
