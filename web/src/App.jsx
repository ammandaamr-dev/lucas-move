import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase.js';
import { StoreProvider, useStore } from './lib/store.jsx';
import { Icon, Logo, Spinner } from './components/ui.jsx';
import Auth from './screens/Auth.jsx';
import Onboarding from './screens/Onboarding.jsx';
import Home from './screens/Home.jsx';
import Workouts from './screens/Workouts.jsx';
import Challenges from './screens/Challenges.jsx';
import History from './screens/History.jsx';
import Profile from './screens/Profile.jsx';
import Player from './screens/Player.jsx';

const TABS = [
  { id: 'inicio', label: 'Início', icon: 'home' },
  { id: 'treinos', label: 'Treinos', icon: 'dumbbell' },
  { id: 'desafios', label: 'Desafios', icon: 'flame' },
  { id: 'historico', label: 'Histórico', icon: 'calendar' },
  { id: 'perfil', label: 'Perfil', icon: 'user' },
];

export default function App() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <div className="boot"><Logo /><Spinner label="Carregando" /></div>;
  if (!session) return <Auth />;
  return <StoreProvider key={session.user.id} user={session.user}><Shell /></StoreProvider>;
}

function useHashTab() {
  const read = () => {
    const h = location.hash.replace('#', '');
    return TABS.some((t) => t.id === h) ? h : 'inicio';
  };
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const f = () => setTab(read());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  const go = (t) => { if (location.hash !== `#${t}`) location.hash = t; setTab(t); window.scrollTo(0, 0); };
  return [tab, go];
}

function Shell() {
  const store = useStore();
  const [tab, go] = useHashTab();
  const [player, setPlayer] = useState(null); // {day, kind}
  const reduce = !!store.profile?.reduce_motion;

  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', reduce); }, [reduce]);

  // nova semana: aviso no app e notificação opcional
  const fresh = store.current && store.profile?.onboarded && store.profile.last_seen_plan_id !== store.current.id;
  useEffect(() => {
    if (!fresh) return;
    if (store.profile.notify_new_week && 'Notification' in window && Notification.permission === 'granted' && store.profile.last_seen_plan_id) {
      navigator.serviceWorker?.ready.then((reg) => reg.showNotification('LUCAS MOVE', { body: 'Sua nova semana de treino foi publicada.', icon: 'icons/icon-192.png' })).catch(() => {});
    }
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!store.loaded) return <div className="boot"><Logo /><Spinner label="Carregando seus dados" /></div>;
  if (!store.profile?.onboarded) return <Onboarding />;

  const seen = () => store.saveProfile({ last_seen_plan_id: store.current.id }).catch(() => {});
  const open = (p) => setPlayer(p);

  return (
    <div className="app">
      <header className="topbar">
        <Logo small />
        <div className="topbar-status">
          {!store.online && <span className="chip chip-warn"><Icon name="wifi-off" /> Offline</span>}
          {store.queue.length > 0 && <span className="chip">{store.queue.length} a sincronizar</span>}
        </div>
      </header>
      {fresh && (
        <div className="toast" role="status">
          <Icon name="flame" /> <span><b>Nova semana publicada.</b> {store.current.plan?.headline}</span>
          <button className="btn-text" onClick={() => { seen(); go('treinos'); }}>Ver</button>
          <button className="btn-icon" aria-label="Dispensar aviso" onClick={seen}><Icon name="x" /></button>
        </div>
      )}
      {store.syncError && (
        <div className="toast toast-error" role="alert">
          <span>{store.syncError}</span>
          <button className="btn-icon" aria-label="Fechar" onClick={() => store.setSyncError(null)}><Icon name="x" /></button>
        </div>
      )}
      <main className="screen" id="main">
        {tab === 'inicio' && <Home go={go} open={open} />}
        {tab === 'treinos' && <Workouts open={open} />}
        {tab === 'desafios' && <Challenges />}
        {tab === 'historico' && <History />}
        {tab === 'perfil' && <Profile />}
      </main>
      <nav className="tabbar" aria-label="Navegação principal">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${tab === t.id ? 'on' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <Icon name={t.icon} /><span>{t.label}</span>
          </button>
        ))}
      </nav>
      {player && <Player {...player} onClose={() => setPlayer(null)} />}
    </div>
  );
}
