-- Notificações push (Web Push com VAPID) do LUCAS MOVE, separadas das do Amanda Move.

create table if not exists public.lm_push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists lm_push_subscriptions_user on public.lm_push_subscriptions (user_id);

create table if not exists public.lm_notification_prefs (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  new_week boolean not null default true,
  daily boolean not null default true,
  daily_time text not null default '07:00' check (daily_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  challenges boolean not null default true,
  last_week date,
  last_daily date,
  last_challenge date,
  updated_at timestamptz not null default now()
);

alter table public.lm_push_subscriptions enable row level security;
alter table public.lm_notification_prefs enable row level security;
revoke all on public.lm_push_subscriptions, public.lm_notification_prefs from anon;
grant select, insert, update, delete on public.lm_push_subscriptions, public.lm_notification_prefs to authenticated;

drop policy if exists lm_push_own on public.lm_push_subscriptions;
create policy lm_push_own on public.lm_push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists lm_notif_own on public.lm_notification_prefs;
create policy lm_notif_own on public.lm_notification_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Chaves VAPID: geradas pela função lm-notify na primeira execução e guardadas em private.lm_settings
create or replace function public.lm_vapid_get() returns jsonb
language sql security definer set search_path = '' stable as $$
  select jsonb_build_object(
    'public', (select value from private.lm_settings where key = 'vapid_public'),
    'private', (select value from private.lm_settings where key = 'vapid_private'));
$$;
create or replace function public.lm_vapid_init(p_public text, p_private text) returns void
language sql security definer set search_path = '' as $$
  insert into private.lm_settings (key, value) values ('vapid_public', p_public), ('vapid_private', p_private)
  on conflict (key) do nothing;
$$;
revoke all on function public.lm_vapid_get(), public.lm_vapid_init(text, text) from public, anon, authenticated;
grant execute on function public.lm_vapid_get(), public.lm_vapid_init(text, text) to service_role;

-- Varredura a cada 15 minutos
select cron.unschedule('lucas-move-notify') where exists (select 1 from cron.job where jobname = 'lucas-move-notify');
select cron.schedule(
  'lucas-move-notify',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://sjanuubwcsykthgwcggf.supabase.co/functions/v1/lm-notify',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron-secret', (select value from private.lm_settings where key = 'cron_secret')),
    body := '{"trigger":"cron"}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
