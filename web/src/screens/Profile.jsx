import { useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { supabase, callGenerator } from '../lib/supabase.js';
import { ConfirmButton, Icon, Spinner } from '../components/ui.jsx';
import { ProfileStep, profileFormDefaults, stepErrors, toRow } from './Onboarding.jsx';

const STEP_NAMES = ['Você', 'Agenda', 'Equipamentos', 'Cargas atuais', 'Corrida', 'Core', 'Saúde'];
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const RUN_STATUS = { success: 'publicado', fallback: 'plano seguro publicado', failed: 'falhou', running: 'em andamento', skipped: 'ignorado' };
const TRIGGER = { cron: 'automático', manual: 'manual', onboarding: 'perfil inicial' };

export default function Profile() {
  const store = useStore();
  return (
    <div className="stack">
      <h1 className="display">Perfil</h1>
      <SystemStatus />
      <EditProfile />
      <Preferences />
      <section className="card">
        <div className="card-head"><h2>Seus dados</h2></div>
        <ExportButton />
        <button className="btn btn-ghost btn-block" onClick={() => supabase.auth.signOut()}>Sair da conta</button>
        <p className="small muted">Conectado como {store.user.email}</p>
      </section>
    </div>
  );
}

function SystemStatus() {
  const store = useStore();
  const s = store.status;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const runs = store.schedRuns.filter((r) => r.week_start === store.now.weekStart);

  async function regenerate() {
    setBusy(true); setMsg(null);
    try {
      const r = await callGenerator('regenerate');
      setMsg(r.status === 'success' ? 'Nova versão da semana publicada. O histórico anterior foi mantido.' : r.status === 'fallback' ? 'A geração falhou; o plano válido atual foi mantido.' : 'Não foi possível gerar agora.');
      await store.loadAll();
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }

  return (
    <section className="card">
      <div className="card-head"><h2>Renovação automática</h2><button className="btn-icon" aria-label="Atualizar estado" onClick={store.refreshStatus}><Icon name="refresh" /></button></div>
      {!s ? <Spinner label="Verificando" /> : s.error ? <p className="error">Não foi possível verificar: {s.error}</p> : (
        <ul className="status-list">
          <li className={s.scheduler?.configured ? 'ok' : 'bad'}>
            <b>Agendador</b>
            {s.scheduler?.configured
              ? <span>Ativo. Toda segunda às 00h no fuso {store.tz}, mesmo com o app fechado. Última verificação: {fmt(s.scheduler.last_tick_at)}.</span>
              : <span>Não configurado. A semana não renova sozinha até ele ser ativado.</span>}
          </li>
          <li className={s.ai_configured ? 'ok' : 'warn'}>
            <b>IA</b>
            {s.ai_configured
              ? <span>Configurada no servidor. Cada plano passa pela validação antes de publicar.</span>
              : <span>Não configurada. Os planos são gerados por regras determinísticas, também validadas.</span>}
          </li>
        </ul>
      )}
      <h3>Esta semana</h3>
      {runs.length === 0 ? <p className="muted small">Nenhuma execução registrada nesta semana.</p> : (
        <ul className="runs">
          {runs.map((r) => (
            <li key={r.id}><span>{fmt(r.started_at)}</span><span>{TRIGGER[r.trigger]}</span><b className={`st-${r.status}`}>{RUN_STATUS[r.status]}</b>{r.source && <small>{r.source === 'ai' ? 'IA' : r.source === 'rules' ? 'regras' : 'plano seguro'}</small>}{r.error && <small className="error">{r.error}</small>}</li>
          ))}
        </ul>
      )}
      {busy ? <Spinner label="Gerando nova versão" /> : (
        <ConfirmButton className="btn btn-ghost btn-block" disabled={!store.online} confirmText="Gerar uma nova versão desta semana? Registros e semanas anteriores continuam salvos." onConfirm={regenerate}>
          <Icon name="refresh" /> Regenerar semana
        </ConfirmButton>
      )}
      {msg && <p className="note">{msg}</p>}
    </section>
  );
}

function EditProfile() {
  const store = useStore();
  const [f, setF] = useState(() => profileFormDefaults(store.profile));
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const errs = STEP_NAMES.flatMap((_, i) => stepErrors(i, f));
    if (errs.length) { setMsg({ ok: false, text: errs.join(' ') }); return; }
    setBusy(true);
    try {
      await store.saveProfile({ ...toRow(f), onboarded: true });
      setMsg({ ok: true, text: 'Perfil salvo. As mudanças entram na próxima renovação ou ao regenerar a semana.' });
    } catch (e) { setMsg({ ok: false, text: e.message }); } finally { setBusy(false); }
  }

  return (
    <section className="card">
      <div className="card-head"><h2>Dados de treino</h2></div>
      {STEP_NAMES.map((n, i) => (
        <details key={n} className="acc" open={open === i} onToggle={(e) => e.currentTarget.open && setOpen(i)}>
          <summary>{n}</summary>
          <ProfileStep step={i} f={f} setF={setF} />
        </details>
      ))}
      {msg && <p className={msg.ok ? 'note' : 'error'} role="status">{msg.text}</p>}
      <button className="btn btn-red btn-block" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar perfil'}</button>
    </section>
  );
}

function Preferences() {
  const store = useStore();
  const p = store.profile;
  const [err, setErr] = useState(null);
  const supported = 'Notification' in window;

  async function toggleNotify(on) {
    setErr(null);
    if (on && supported) {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setErr('O navegador não permitiu notificações.'); return; }
    }
    store.saveProfile({ notify_new_week: on }).catch((e) => setErr(e.message));
  }

  return (
    <section className="card">
      <div className="card-head"><h2>Preferências</h2></div>
      <label className="switch"><input id="pref-motion" type="checkbox" checked={!!p.reduce_motion} onChange={(e) => store.saveProfile({ reduce_motion: e.target.checked })} /><span>Reduzir animações</span></label>
      <label className="switch"><input id="pref-notify" type="checkbox" disabled={!supported} checked={!!p.notify_new_week} onChange={(e) => toggleNotify(e.target.checked)} /><span>Avisar quando a nova semana for publicada</span></label>
      <p className="small muted">{supported ? 'O aviso aparece quando você abre o app depois da renovação.' : 'Este navegador não suporta notificações; o aviso aparece dentro do app.'}</p>
      {err && <p className="error">{err}</p>}
    </section>
  );
}

function ExportButton() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  async function run() {
    setBusy(true); setErr(null);
    try {
      const { data, error } = await supabase.rpc('lm_export');
      if (error) throw error;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `lucas-move-historico-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <>
      <button className="btn btn-ghost btn-block" onClick={run} disabled={busy}><Icon name="download" /> {busy ? 'Exportando…' : 'Exportar histórico (JSON)'}</button>
      {err && <p className="error">{err}</p>}
    </>
  );
}
