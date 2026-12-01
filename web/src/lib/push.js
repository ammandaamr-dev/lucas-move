// Notificações push com o app fechado (Web Push). A chave pública vem da função lm-notify;
// a assinatura do aparelho e as preferências ficam no Supabase, protegidas por RLS.
import { supabase, SUPABASE_URL, SUPABASE_KEY } from './supabase.js';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

async function callNotify(action) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/lm-notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
    body: JSON.stringify({ action }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Erro ${res.status}`);
  return body;
}

function keyToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function loadPrefs() {
  const { data, error } = await supabase.from('lm_notification_prefs').select('*').maybeSingle();
  if (error) throw error;
  return data;
}

export async function savePrefs(patch) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from('lm_notification_prefs')
    .upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }).select().single();
  if (error) throw error;
  return data;
}

// Liga as notificações neste aparelho. weekStart evita avisar de novo a semana que já está aberta.
export async function enablePush(weekStart) {
  if (!pushSupported()) throw new Error('Este navegador não recebe notificações.');
  if (isIOS() && !isStandalone()) throw new Error('No iPhone, primeiro adicione o app à Tela de Início (Compartilhar → Adicionar à Tela de Início) e abra por lá.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('As notificações foram bloqueadas. Libere nas configurações do celular para este app.');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await callNotify('key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  const j = sub.toJSON();
  const { error } = await supabase.from('lm_push_subscriptions')
    .upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 300) }, { onConflict: 'endpoint' });
  if (error) throw error;
  const prefs = await loadPrefs();
  return prefs || savePrefs({ last_week: weekStart });
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (sub) {
    await supabase.from('lm_push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }
}

export const sendTest = () => callNotify('test');
