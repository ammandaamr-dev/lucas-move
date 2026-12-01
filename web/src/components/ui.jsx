import { useState } from 'react';

const PATHS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  dumbbell: 'M2 10h2v4H2zM20 10h2v4h-2zM5 7h3v10H5zM16 7h3v10h-3zM8 11h8v2H8z',
  flame: 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9.5z',
  calendar: 'M4 5h16v16H4zM4 9h16M8 3v4M16 3v4',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  play: 'M7 4l13 8-13 8z',
  check: 'M4 12l5 5L20 6',
  x: 'M6 6l12 12M18 6L6 18',
  timer: 'M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 10v4l2 2M9 2h6',
  run: 'M14 4a2 2 0 1 0 0 .1M10 21l2-6 3 3v3M7 12l3-4 4 1 3 3M8 14l-3 2',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.1',
  'wifi-off': 'M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.4-1.8M12 20v.1',
  chevron: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a4 4 0 0 0 4 4M16 6h4a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6',
  download: 'M12 4v12M6 10l6 6 6-6M4 20h16',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 11v6M12 7v.1',
  swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
};

export function Icon({ name, size = 20, title }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      <path d={PATHS[name] || PATHS.info} />
    </svg>
  );
}

export function Logo({ small }) {
  return <div className={`logo ${small ? 'logo-sm' : ''}`} aria-label="LUCAS MOVE"><span>LUCAS</span><span className="logo-move">MOVE</span></div>;
}

export function Spinner({ label }) {
  return <div className="spinner" role="status"><span className="spin" />{label && <span>{label}…</span>}</div>;
}

export function Bar({ value, max, tone = 'red', label }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`bar bar-${tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className="bar-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ icon = 'info', title, children }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <h3>{title}</h3>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, unit, hint }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}{unit && <small>{unit}</small>}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

// confirmação dentro da página (sem confirm())
export function ConfirmButton({ children, confirmText, onConfirm, className = 'btn', disabled }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className={className} disabled={disabled} onClick={() => setAsk(true)}>{children}</button>;
  return (
    <div className="confirm">
      <span>{confirmText}</span>
      <button className="btn btn-red" onClick={() => { setAsk(false); onConfirm(); }}>Confirmar</button>
      <button className="btn btn-ghost" onClick={() => setAsk(false)}>Cancelar</button>
    </div>
  );
}

// Ícone simples do padrão de movimento: usado quando não há foto/vídeo licenciado
const MOVES = {
  agachar: <><circle cx="32" cy="12" r="5" /><path d="M32 17v14l-8 8 4 12M32 31l8 8-4 12M18 22h28" /></>,
  dobradica: <><circle cx="22" cy="16" r="5" /><path d="M26 20l16 10v20M42 30l-4 20M30 26v14M24 40h16" /></>,
  unilateral: <><circle cx="30" cy="10" r="5" /><path d="M30 15v18l-10 6v12M30 33l10 8v10" /></>,
  quadril: <><circle cx="12" cy="36" r="5" /><path d="M16 38l14-6 12 4v14M30 32l10-2M8 46h48" /></>,
  isolador: <><circle cx="32" cy="12" r="5" /><path d="M32 17v20M32 24l12 6M32 37l-6 14M32 37l6 14" /></>,
  'empurrar-horizontal': <><path d="M8 40h48M16 40v-6h32v6" /><circle cx="14" cy="30" r="5" /><path d="M24 30V16M40 30V16M18 16h28" /></>,
  'empurrar-vertical': <><circle cx="32" cy="22" r="5" /><path d="M32 27v16l-6 10M32 43l6 10M22 8v12M42 8v12M18 8h28" /></>,
  'puxar-horizontal': <><circle cx="18" cy="20" r="5" /><path d="M22 24l18 8v16M40 32l-4 16M24 28l10 10h12" /></>,
  'puxar-vertical': <><path d="M12 8h40" /><circle cx="32" cy="22" r="5" /><path d="M24 8l4 12M40 8l-4 12M32 27v14l-4 12M32 41l4 12" /></>,
  'core-dinamico': <><circle cx="16" cy="34" r="5" /><path d="M20 36l12-6 12 10M32 30l6-10M8 48h48" /></>,
  'core-estabilidade': <><circle cx="12" cy="34" r="5" /><path d="M16 36h34l4 10M22 36v10M8 48h48" /></>,
};
export function MoveIcon({ pattern, size = 64 }) {
  return (
    <svg className="move-icon" width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {MOVES[pattern] || MOVES.isolador}
    </svg>
  );
}

// Gráficos simples em SVG, desenhados na mesma escala e com rótulos das cores do tema
export function LineChart({ points, unit = '', height = 160, label }) {
  if (!points.length) return null;
  const W = 320; const H = height; const pad = { l: 40, r: 12, t: 12, b: 26 };
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys); let max = Math.max(...ys);
  if (min === max) { min = Math.max(0, min - 5); max += 5; }
  const x = (i) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.y)}`).join(' ');
  const ticks = [min, (min + max) / 2, max];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {ticks.map((t) => (
        <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" /><text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="axis">{Math.round(t * 10) / 10}</text></g>
      ))}
      <path d={`${d} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`} className="area" />
      <path d={d} className="line" />
      {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.y)} r={i === points.length - 1 ? 4.5 : 3} className={i === points.length - 1 ? 'dot dot-last' : 'dot'}><title>{`${p.x}: ${p.y}${unit}`}</title></circle>)}
      <text x={x(0)} y={H - 6} className="axis" textAnchor="start">{points[0].x}</text>
      {points.length > 1 && <text x={x(points.length - 1)} y={H - 6} className="axis" textAnchor="end">{points[points.length - 1].x}</text>}
    </svg>
  );
}

export function BarChart({ points, unit = '', height = 150, label, tone = 'red' }) {
  const W = 320; const H = height; const pad = { l: 36, r: 8, t: 14, b: 24 };
  const max = Math.max(1, ...points.map((p) => p.y));
  const bw = (W - pad.l - pad.r) / points.length;
  const y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[0, max / 2, max].map((t) => (
        <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" /><text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="axis">{Math.round(t * 10) / 10}</text></g>
      ))}
      {points.map((p, i) => (
        <g key={p.x}>
          <rect x={pad.l + i * bw + bw * 0.18} y={y(p.y)} width={bw * 0.64} height={Math.max(0, H - pad.b - y(p.y))} rx="3" className={`barmark barmark-${tone}`}><title>{`${p.x}: ${p.y}${unit}`}</title></rect>
          <text x={pad.l + i * bw + bw / 2} y={H - 8} textAnchor="middle" className="axis">{p.short}</text>
        </g>
      ))}
    </svg>
  );
}
