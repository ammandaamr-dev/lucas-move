import { DOW_SHORT } from '@shared/dates.js';
import { Icon } from './ui.jsx';

export function PlanBadge({ plan }) {
  if (!plan) return null;
  const chips = [];
  if (plan.plan?.fixed) chips.push(<span key="x" className="chip chip-red">Treino fixo</span>);
  else if (plan.is_safe_fallback) chips.push(<span key="f" className="chip chip-warn" title="A geração falhou; este é um plano seguro e o sistema tenta de novo automaticamente.">Plano seguro</span>);
  else if (plan.source === 'ai') chips.push(<span key="a" className="chip chip-red">Gerado por IA e validado</span>);
  else chips.push(<span key="r" className="chip">Gerado por regras</span>);
  if (plan.is_recovery_week) chips.push(<span key="rec" className="chip chip-blue">Semana de recuperação</span>);
  return <div className="chips-inline">{chips}</div>;
}

// Marcadores do que foi feito em cada dia da semana
export function doneByDate(store, weekStart, weekEnd) {
  const out = {};
  const mark = (d, k) => { (out[d] ||= new Set()).add(k); };
  for (const s of store.sessions) if (s.status === 'completed' && s.kind === 'strength' && s.date >= weekStart && s.date <= weekEnd) mark(s.date, 'strength');
  for (const r of store.runs) if (r.completed && r.date >= weekStart && r.date <= weekEnd) mark(r.date, 'run');
  for (const e of store.entries) if (e.date >= weekStart && e.date <= weekEnd && (e.reps || e.seconds)) mark(e.date, 'abs');
  return out;
}

export function DayStrip({ plan, done, today, onPick, selected }) {
  return (
    <div className="daystrip" role="list">
      {plan.days.map((d) => {
        const doneSet = done[d.date] || new Set();
        const planned = [d.strength && 'strength', d.run && 'run', d.abs && 'abs'].filter(Boolean);
        const allDone = planned.length > 0 && planned.every((k) => doneSet.has(k));
        return (
          <button key={d.day} role="listitem" className={`day ${d.date === today ? 'today' : ''} ${selected === d.day ? 'sel' : ''} ${allDone ? 'done' : ''}`}
            onClick={() => onPick?.(d.day)} aria-label={`${DOW_SHORT[d.day]} ${d.date.slice(8)}: ${planned.length ? planned.map(kindName).join(', ') : 'descanso'}${allDone ? ', concluído' : ''}`}>
            <span className="day-name">{DOW_SHORT[d.day]}</span>
            <span className="day-num">{d.date.slice(8)}</span>
            <span className="day-dots">
              {d.strength && <i className={`dot-k k-strength ${d.strength.focus === 'legs' ? 'legs' : ''} ${doneSet.has('strength') ? 'ok' : ''}`} />}
              {d.run && <i className={`dot-k k-run ${doneSet.has('run') ? 'ok' : ''}`} />}
              {d.abs && <i className={`dot-k k-abs ${doneSet.has('abs') ? 'ok' : ''}`} />}
            </span>
            {allDone && <span className="day-check"><Icon name="check" size={12} /></span>}
          </button>
        );
      })}
    </div>
  );
}

export const kindName = (k) => ({ strength: 'musculação', run: 'corrida', abs: 'ABS' }[k] || k);

export function Legend() {
  return (
    <div className="legend">
      <span><i className="dot-k k-strength ok" /> Musculação</span>
      <span><i className="dot-k k-strength legs ok" /> Pernas</span>
      <span><i className="dot-k k-run ok" /> Corrida</span>
      <span><i className="dot-k k-abs ok" /> ABS</span>
    </div>
  );
}
