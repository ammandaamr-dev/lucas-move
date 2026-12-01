-- LUCAS MOVE: schema (tabelas com prefixo lm_ para conviver com outros apps no mesmo projeto)
-- Todas as tabelas têm RLS por usuário. Planos, desafios e execuções do agendador só são
-- escritos pelo servidor (service_role, via função lm_publish_plan).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- perfil
create table if not exists public.lm_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  age int check (age between 13 and 100),
  experience text check (experience in ('iniciante','intermediario','avancado')),
  available_days int[] not null default '{}',          -- 0 = segunda ... 6 = domingo
  leg_day int check (leg_day between 0 and 6),
  split_pref text check (split_pref in ('upper_ab','push_pull','full_upper','auto')),
  session_minutes int check (session_minutes between 20 and 150),
  equipment text[] not null default '{}',
  current_lifts jsonb not null default '[]'::jsonb,     -- [{slug, load_kg, reps}]
  run_history text check (run_history in ('nunca','iniciante','regular','experiente')),
  weekly_km numeric(5,1) check (weekly_km between 0 and 200),
  weekly_run_minutes int check (weekly_run_minutes between 0 and 1200),
  run_goal text check (char_length(run_goal) <= 300),
  abs_baseline jsonb not null default '{}'::jsonb,      -- {crunch_reps, plank_seconds}
  pain text check (char_length(pain) <= 500),
  injuries text check (char_length(injuries) <= 500),
  restrictions text check (char_length(restrictions) <= 500),
  timezone text not null default 'America/Sao_Paulo' check (char_length(timezone) <= 64),
  reduce_motion boolean not null default false,
  notify_new_week boolean not null default false,
  onboarded boolean not null default false,
  last_seen_plan_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lm_profiles_days_valid check (available_days <@ array[0,1,2,3,4,5,6]),
  constraint lm_profiles_legday_available check (leg_day is null or leg_day = any(available_days))
);

-- ---------------------------------------------------------------- plano semanal
create table if not exists public.lm_weekly_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  version int not null default 1,
  status text not null check (status in ('active','archived','superseded')),
  source text not null check (source in ('ai','rules','safe_fallback')),
  is_safe_fallback boolean not null default false,
  is_recovery_week boolean not null default false,
  trigger text not null check (trigger in ('cron','manual','onboarding')),
  model text,
  plan jsonb not null,
  analysis jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, week_start, version),
  unique (id, user_id)
);
-- chave única usuário+semana para o plano vigente
create unique index if not exists lm_weekly_plans_one_active
  on public.lm_weekly_plans (user_id, week_start) where status = 'active';
create index if not exists lm_weekly_plans_user_week on public.lm_weekly_plans (user_id, week_start desc);

-- ---------------------------------------------------------------- sessões e registros
create table if not exists public.lm_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  plan_id uuid,
  date date not null,
  kind text not null check (kind in ('strength','run','abs')),
  day_index int check (day_index between 0 and 6),
  title text check (char_length(title) <= 120),
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  pain_flag boolean not null default false,
  notes text check (char_length(notes) <= 1000),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, client_id),
  unique (id, user_id),
  foreign key (plan_id, user_id) references public.lm_weekly_plans (id, user_id)
);
create index if not exists lm_sessions_user_date on public.lm_sessions (user_id, date);

create table if not exists public.lm_set_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  session_id uuid not null,
  exercise_slug text not null check (char_length(exercise_slug) <= 60),
  set_number int not null check (set_number between 1 and 20),
  load_kg numeric(6,2) check (load_kg between 0 and 1000),
  reps int check (reps between 0 and 200),
  rir int check (rir between 0 and 10),
  completed boolean not null default true,
  logged_at timestamptz not null default now(),
  unique (user_id, client_id),
  foreign key (session_id, user_id) references public.lm_sessions (id, user_id) on delete cascade
);
create index if not exists lm_set_logs_user_ex on public.lm_set_logs (user_id, exercise_slug, logged_at);

create table if not exists public.lm_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  session_id uuid,
  date date not null,
  run_type text check (char_length(run_type) <= 30),
  distance_km numeric(6,2) check (distance_km between 0 and 200),
  duration_min numeric(6,1) check (duration_min between 0 and 1000),
  effort int check (effort between 1 and 10),
  completed boolean not null default true,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  unique (user_id, client_id),
  foreign key (session_id, user_id) references public.lm_sessions (id, user_id) on delete set null (session_id)
);
create index if not exists lm_runs_user_date on public.lm_runs (user_id, date);

-- ---------------------------------------------------------------- desafios
create table if not exists public.lm_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  kind text not null check (kind in ('abs','run')),
  title text not null,
  target_reps int check (target_reps >= 0),
  target_seconds int check (target_seconds >= 0),
  target_km numeric(6,1) check (target_km >= 0),
  target_minutes int check (target_minutes >= 0),
  metric text not null check (metric in ('reps_seconds','km','minutes')),
  details jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, week_start, kind),
  unique (id, user_id)
);

create table if not exists public.lm_challenge_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  challenge_id uuid not null,
  date date not null,
  exercise_slug text check (char_length(exercise_slug) <= 60),
  reps int not null default 0 check (reps between 0 and 2000),
  seconds int not null default 0 check (seconds between 0 and 36000),
  km numeric(6,2) not null default 0 check (km between 0 and 200),
  minutes numeric(6,1) not null default 0 check (minutes between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id),
  foreign key (challenge_id, user_id) references public.lm_challenges (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------- execuções do agendador
create table if not exists public.lm_scheduler_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  trigger text not null check (trigger in ('cron','manual','onboarding')),
  status text not null check (status in ('running','success','fallback','failed','skipped')),
  attempt int not null default 1,
  source text,
  model text,
  error text,
  validation_errors jsonb,
  plan_id uuid,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists lm_scheduler_runs_user on public.lm_scheduler_runs (user_id, week_start, started_at desc);

-- ---------------------------------------------------------------- RLS
alter table public.lm_profiles enable row level security;
alter table public.lm_weekly_plans enable row level security;
alter table public.lm_sessions enable row level security;
alter table public.lm_set_logs enable row level security;
alter table public.lm_runs enable row level security;
alter table public.lm_challenges enable row level security;
alter table public.lm_challenge_entries enable row level security;
alter table public.lm_scheduler_runs enable row level security;

create policy lm_profiles_own on public.lm_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy lm_plans_read on public.lm_weekly_plans for select to authenticated
  using (user_id = (select auth.uid()));
create policy lm_challenges_read on public.lm_challenges for select to authenticated
  using (user_id = (select auth.uid()));
create policy lm_runs_sched_read on public.lm_scheduler_runs for select to authenticated
  using (user_id = (select auth.uid()));

create policy lm_sessions_own on public.lm_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy lm_set_logs_own on public.lm_set_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy lm_runs_own on public.lm_runs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy lm_entries_own on public.lm_challenge_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- updated_at
create or replace function public.lm_touch() returns trigger language plpgsql
set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
create trigger lm_profiles_touch before update on public.lm_profiles for each row execute function public.lm_touch();
create trigger lm_sessions_touch before update on public.lm_sessions for each row execute function public.lm_touch();
create trigger lm_entries_touch before update on public.lm_challenge_entries for each row execute function public.lm_touch();

-- validação de perfil no servidor: dia de pernas precisa estar entre os dias disponíveis,
-- equipamentos e cargas com formato esperado
create or replace function public.lm_profile_validate() returns trigger language plpgsql
set search_path = '' as $$
begin
  if jsonb_typeof(new.current_lifts) <> 'array' or jsonb_array_length(new.current_lifts) > 40 then
    raise exception 'current_lifts inválido';
  end if;
  if coalesce(array_length(new.equipment,1),0) > 30 then raise exception 'equipamentos demais'; end if;
  if new.onboarded and (new.experience is null or coalesce(array_length(new.available_days,1),0) = 0
      or new.leg_day is null or new.session_minutes is null or new.run_history is null) then
    raise exception 'perfil incompleto: experiência, dias, dia de pernas, duração e histórico de corrida são obrigatórios';
  end if;
  begin
    perform now() at time zone new.timezone;
  exception when others then
    raise exception 'fuso horário inválido: %', new.timezone;
  end;
  return new;
end $$;
create trigger lm_profiles_validate before insert or update on public.lm_profiles
  for each row execute function public.lm_profile_validate();

-- ---------------------------------------------------------------- publicação transacional
create or replace function public.lm_publish_plan(
  p_user uuid, p_week date, p_plan jsonb, p_source text, p_is_fallback boolean,
  p_recovery boolean, p_trigger text, p_model text, p_analysis jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_cur public.lm_weekly_plans;
  v_id uuid;
  v_version int;
  v_abs jsonb := p_plan -> 'abs_challenge';
  v_run jsonb := p_plan -> 'run_challenge';
begin
  -- serializa publicações concorrentes do mesmo usuário+semana
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_week::text, 0));

  select * into v_cur from public.lm_weekly_plans
   where user_id = p_user and week_start = p_week and status = 'active';

  -- idempotência: o agendador não sobrescreve um plano válido já publicado
  if found and p_trigger = 'cron' and not v_cur.is_safe_fallback then
    return jsonb_build_object('plan_id', v_cur.id, 'published', false, 'reason', 'already_published');
  end if;
  -- um plano de segurança nunca substitui um plano válido
  if found and p_is_fallback and not v_cur.is_safe_fallback then
    return jsonb_build_object('plan_id', v_cur.id, 'published', false, 'reason', 'keep_valid_plan');
  end if;

  if found then
    update public.lm_weekly_plans set status = 'superseded' where id = v_cur.id;
  end if;

  -- arquiva semanas anteriores (nunca apaga)
  update public.lm_weekly_plans set status = 'archived'
   where user_id = p_user and status = 'active' and week_start < p_week;

  select coalesce(max(version), 0) + 1 into v_version
    from public.lm_weekly_plans where user_id = p_user and week_start = p_week;

  insert into public.lm_weekly_plans (user_id, week_start, version, status, source, is_safe_fallback,
      is_recovery_week, trigger, model, plan, analysis)
  values (p_user, p_week, v_version, 'active', p_source, p_is_fallback, p_recovery, p_trigger, p_model,
      p_plan, coalesce(p_analysis, '{}'::jsonb))
  returning id into v_id;

  -- desafios: um por usuário+semana+tipo; regenerar atualiza a meta e preserva os lançamentos
  if v_abs is not null then
    insert into public.lm_challenges (user_id, week_start, kind, title, target_reps, target_seconds, metric, details)
    values (p_user, p_week, 'abs', coalesce(v_abs->>'title','ABS CHALLENGE'),
            (v_abs->>'target_reps')::int, (v_abs->>'target_seconds')::int, 'reps_seconds', v_abs)
    on conflict (user_id, week_start, kind) do update
      set title = excluded.title, target_reps = excluded.target_reps,
          target_seconds = excluded.target_seconds, details = excluded.details, updated_at = now();
  end if;
  if v_run is not null then
    insert into public.lm_challenges (user_id, week_start, kind, title, target_km, target_minutes, metric, details)
    values (p_user, p_week, 'run', coalesce(v_run->>'title','RUN CHALLENGE'),
            case when v_run->>'metric' = 'km' then (v_run->>'target')::numeric end,
            case when v_run->>'metric' = 'minutes' then round((v_run->>'target')::numeric)::int end,
            case when v_run->>'metric' = 'km' then 'km' else 'minutes' end, v_run)
    on conflict (user_id, week_start, kind) do update
      set title = excluded.title, target_km = excluded.target_km, target_minutes = excluded.target_minutes,
          metric = excluded.metric, details = excluded.details, updated_at = now();
  end if;

  return jsonb_build_object('plan_id', v_id, 'published', true, 'version', v_version);
end $$;

revoke all on function public.lm_publish_plan(uuid, date, jsonb, text, boolean, boolean, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.lm_publish_plan(uuid, date, jsonb, text, boolean, boolean, text, text, jsonb) to service_role;

-- ---------------------------------------------------------------- segredo do agendador
create schema if not exists private;
create table if not exists private.lm_settings (key text primary key, value text not null);
revoke all on schema private from public, anon, authenticated;
revoke all on private.lm_settings from public, anon, authenticated;
insert into private.lm_settings (key, value)
values ('cron_secret', encode(gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create or replace function public.lm_verify_cron(p_secret text) returns boolean
language sql security definer set search_path = '' stable as $$
  select exists (select 1 from private.lm_settings where key = 'cron_secret' and value = p_secret);
$$;
revoke all on function public.lm_verify_cron(text) from public, anon, authenticated;
grant execute on function public.lm_verify_cron(text) to service_role;

-- ---------------------------------------------------------------- exportação do histórico
create or replace function public.lm_export() returns jsonb
language sql security invoker set search_path = '' stable as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.lm_profiles p where p.user_id = auth.uid()),
    'plans', coalesce((select jsonb_agg(to_jsonb(w) order by w.week_start, w.version) from public.lm_weekly_plans w where w.user_id = auth.uid()), '[]'),
    'sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.date) from public.lm_sessions s where s.user_id = auth.uid()), '[]'),
    'sets', coalesce((select jsonb_agg(to_jsonb(x) order by x.logged_at) from public.lm_set_logs x where x.user_id = auth.uid()), '[]'),
    'runs', coalesce((select jsonb_agg(to_jsonb(r) order by r.date) from public.lm_runs r where r.user_id = auth.uid()), '[]'),
    'challenges', coalesce((select jsonb_agg(to_jsonb(c) order by c.week_start) from public.lm_challenges c where c.user_id = auth.uid()), '[]'),
    'challenge_entries', coalesce((select jsonb_agg(to_jsonb(e) order by e.date) from public.lm_challenge_entries e where e.user_id = auth.uid()), '[]')
  );
$$;
revoke all on function public.lm_export() from public, anon;
grant execute on function public.lm_export() to authenticated;
