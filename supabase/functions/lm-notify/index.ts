// LUCAS MOVE — notificações push (Web Push com VAPID), com o app fechado.
// - pg_cron chama a cada 15 min com x-cron-secret: envia, no fuso do Lucas,
//   (1) aviso da semana nova, (2) lembrete do treino do dia, (3) lembrete dos desafios no sábado.
// - App: GET ou {action:'key'} devolve a chave pública; {action:'test'} (com login) envia um teste.
import { createClient } from 'npm:@supabase/supabase-js@2.119.1';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const APP_URL = 'https://ammandaamr-dev.github.io/lucas-move/';
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

let keys: { public: string; private: string } | null = null;
async function ensureKeys() {
  if (keys) return keys;
  let { data } = await db.rpc('lm_vapid_get');
  if (!data?.public || !data?.private) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = b64url(await crypto.subtle.exportKey('raw', kp.publicKey));
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    await db.rpc('lm_vapid_init', { p_public: pub, p_private: jwk.d });
    ({ data } = await db.rpc('lm_vapid_get'));
  }
  webpush.setVapidDetails(APP_URL, data.public, data.private);
  keys = data;
  return keys!;
}

type Msg = { title: string; body: string; tag?: string; url?: string };
async function sendToUser(userId: string, msg: Msg) {
  const { data: subs } = await db.from('lm_push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', userId);
  let sent = 0;
  const errors: string[] = [];
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...msg, url: msg.url ?? './' }), { TTL: 60 * 60 * 6, urgency: 'normal' });
      sent++;
    } catch (e: any) {
      const code = e?.statusCode;
      if (code === 404 || code === 410) await db.from('lm_push_subscriptions').delete().eq('endpoint', s.endpoint);
      else errors.push(`${code ?? ''} ${String(e?.body ?? e?.message ?? e).slice(0, 120)}`);
    }
  }
  return { devices: subs?.length ?? 0, sent, errors };
}

// ------------------------------------------------------------------ datas no fuso do usuário
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function localNow(tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const dow = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = segunda
  return { date, dow, minutes: Number(p.hour) * 60 + Number(p.minute), weekStart: addDays(date, -dow) };
}

const FOCUS: Record<string, string> = { legs: 'Pernas', upper: 'Superiores', push: 'Empurrar', pull: 'Puxar', upper_a: 'Superiores A', upper_b: 'Superiores B' };

async function sweepUser(pref: any, tz: string) {
  const uid = pref.user_id;
  const now = localNow(tz);
  const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const since = now.minutes - toMin(pref.daily_time);
  const inWindow = since >= 0 && since < 180;
  const patch: Record<string, string> = {};
  const done: string[] = [];

  const { data: plan } = await db.from('lm_weekly_plans').select('id, plan').eq('user_id', uid).eq('week_start', now.weekStart).eq('status', 'active').maybeSingle();

  // 1) semana nova
  if (pref.new_week && plan && pref.last_week !== now.weekStart && now.minutes >= 7 * 60) {
    const n = (plan.plan?.days || []).filter((d: any) => d.strength).length;
    await sendToUser(uid, { title: 'Sua semana nova chegou', body: `${n} treinos pesados, RUN CHALLENGE e ABS CHALLENGE prontos. Bora!`, tag: `semana-${now.weekStart}` });
    patch.last_week = now.weekStart; done.push('new_week');
  }

  // 2) treino do dia (só se ainda não foi concluído)
  if (pref.daily && plan && pref.last_daily !== now.date && inWindow) {
    const day = (plan.plan?.days || []).find((d: any) => d.day === now.dow);
    const parts: string[] = [];
    if (day?.strength) parts.push(FOCUS[day.strength.focus] || 'Musculação');
    if (day?.run) parts.push('Corrida');
    if (day?.abs) parts.push('ABS');
    if (parts.length) {
      const { data: sess } = await db.from('lm_sessions').select('kind').eq('user_id', uid).eq('date', now.date).eq('status', 'completed');
      const doneKinds = new Set((sess ?? []).map((s) => s.kind));
      if (!(day.strength && doneKinds.has('strength'))) {
        await sendToUser(uid, { title: 'Treino de hoje', body: `${parts.join(' · ')}. Hora de pegar pesado.`, tag: `hoje-${now.date}` });
        done.push('daily');
      }
    }
    patch.last_daily = now.date;
  }

  // 3) desafios: sábado, quando falta para a meta
  if (pref.challenges && pref.last_challenge !== now.date && now.dow === 5 && inWindow) {
    const end = addDays(now.weekStart, 6);
    const { data: ch } = await db.from('lm_challenges').select('id, kind, metric, target_reps, target_seconds, target_km, target_minutes, lm_challenge_entries(reps, seconds, km, minutes)')
      .eq('user_id', uid).eq('week_start', now.weekStart);
    const { data: runs } = await db.from('lm_runs').select('distance_km, duration_min').eq('user_id', uid).eq('completed', true).gte('date', now.weekStart).lte('date', end);
    const lines: string[] = [];
    for (const c of ch ?? []) {
      const e = (c as any).lm_challenge_entries || [];
      const sum = (k: string) => e.reduce((a: number, x: any) => a + Number(x[k] || 0), 0);
      if (c.kind === 'abs') {
        const r = sum('reps'); const s = sum('seconds');
        if (r < (c.target_reps || 0) || s < (c.target_seconds || 0)) lines.push(`ABS ${r}/${c.target_reps} reps e ${s}/${c.target_seconds} s`);
      } else if (c.kind === 'run') {
        if (c.metric === 'km') {
          const km = Math.round((sum('km') + (runs ?? []).reduce((a, x) => a + Number(x.distance_km || 0), 0)) * 10) / 10;
          if (km < Number(c.target_km || 0)) lines.push(`RUN ${km}/${c.target_km} km`);
        } else {
          const min = Math.round(sum('minutes') + (runs ?? []).reduce((a, x) => a + Number(x.duration_min || 0), 0));
          if (min < (c.target_minutes || 0)) lines.push(`RUN ${min}/${c.target_minutes} min`);
        }
      }
    }
    if (lines.length) {
      await sendToUser(uid, { title: 'Desafios fecham amanhã', body: `${lines.join(' · ')}. Ainda dá tempo!`, tag: `desafios-${now.weekStart}` });
      done.push('challenges');
    }
    patch.last_challenge = now.date;
  }

  if (Object.keys(patch).length) await db.from('lm_notification_prefs').update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', uid);
  return done;
}

async function sweep() {
  const { data: prefs } = await db.from('lm_notification_prefs').select('*');
  if (!prefs?.length) return [];
  const { data: profs } = await db.from('lm_profiles').select('user_id, timezone').in('user_id', prefs.map((p) => p.user_id));
  const tzOf = new Map((profs ?? []).map((p) => [p.user_id, p.timezone || 'America/Sao_Paulo']));
  const out = [];
  for (const p of prefs) {
    try { out.push({ user: p.user_id, sent: await sweepUser(p, tzOf.get(p.user_id) ?? 'America/Sao_Paulo') }); }
    catch (e) { out.push({ user: p.user_id, error: (e as Error).message }); }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const k = await ensureKeys();
    if (req.method === 'GET') return json({ publicKey: k.public });
    const body = await req.json().catch(() => ({}));
    if (body.action === 'key') return json({ publicKey: k.public });

    const cronSecret = req.headers.get('x-cron-secret');
    if (cronSecret) {
      const { data: ok } = await db.rpc('lm_verify_cron', { p_secret: cronSecret });
      if (!ok) return json({ error: 'não autorizado' }, 401);
      return json({ ok: true, results: await sweep() });
    }

    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: who } = await db.auth.getUser(token);
    if (!who?.user) return json({ error: 'faça login novamente' }, 401);
    if (body.action === 'test') {
      return json(await sendToUser(who.user.id, { title: 'Notificações ativadas', body: 'Pronto! Os avisos do LUCAS MOVE vão chegar aqui.', tag: 'teste' }));
    }
    return json({ error: 'ação desconhecida' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
