import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

export default function Auth() {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } });
        if (error) throw error;
        if (!data.session) setMsg({ ok: true, text: 'Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.' });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] });
        if (error) throw error;
        setMsg({ ok: true, text: 'Enviamos um link para redefinir a senha.' });
      }
    } catch (err) {
      const t = err.message || '';
      setMsg({ ok: false, text: /Invalid login/i.test(t) ? 'E-mail ou senha incorretos.' : /registered/i.test(t) ? 'Este e-mail já tem conta. Use Entrar.' : t });
    } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <div className="auth-hero">
        <img className="auth-cover" src={`${import.meta.env.BASE_URL}cover-square.jpg`} alt="LUCAS MOVE" width="720" height="720" />
        <p className="auth-tag">Strength &amp; Performance</p>
      </div>
      <form className="card auth-card" onSubmit={submit}>
        <h1>{mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Recuperar senha'}</h1>
        <label className="field"><span>E-mail</span>
          <input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label className="field"><span>Senha</span>
            <input id="auth-password" type="password" minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {msg && <p className={msg.ok ? 'note' : 'error'} role="alert">{msg.text}</p>}
        <button className="btn btn-red btn-block" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}</button>
        <div className="auth-links">
          {mode !== 'login' && <button type="button" className="btn-text" onClick={() => setMode('login')}>Já tenho conta</button>}
          {mode !== 'signup' && <button type="button" className="btn-text" onClick={() => setMode('signup')}>Criar conta</button>}
          {mode === 'login' && <button type="button" className="btn-text" onClick={() => setMode('reset')}>Esqueci a senha</button>}
        </div>
      </form>
    </div>
  );
}

// Arte própria: barra e anilhas em perspectiva
export function PlateArt() {
  return (
    <svg className="plate-art" viewBox="0 0 400 160" aria-hidden="true">
      <defs>
        <radialGradient id="pg" cx="50%" cy="40%" r="60%"><stop offset="0" stopColor="#3a3a40" /><stop offset="1" stopColor="#141417" /></radialGradient>
        <linearGradient id="bar" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#d9d9dc" /><stop offset="1" stopColor="#6d6d73" /></linearGradient>
      </defs>
      <rect x="10" y="74" width="380" height="12" rx="4" fill="url(#bar)" />
      {[60, 92, 308, 340].map((cx, i) => (
        <g key={cx}>
          <ellipse cx={cx} cy="80" rx={i % 3 === 0 ? 22 : 16} ry={i % 3 === 0 ? 70 : 54} fill="url(#pg)" stroke="#E52732" strokeWidth="3" />
          <ellipse cx={cx} cy="80" rx="5" ry="12" fill="#0B0B0D" />
        </g>
      ))}
    </svg>
  );
}
