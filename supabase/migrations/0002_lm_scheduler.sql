-- Agendador: pg_cron chama a Edge Function lm-generate de hora em hora (minuto 1).
-- A função decide, no fuso de cada usuário, se a semana precisa ser renovada (segunda 00h)
-- ou se um plano seguro precisa de nova tentativa.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('lucas-move-weekly') where exists (select 1 from cron.job where jobname = 'lucas-move-weekly');

select cron.schedule(
  'lucas-move-weekly',
  '1 * * * *',
  $$
  select net.http_post(
    url := 'https://sjanuubwcsykthgwcggf.supabase.co/functions/v1/lm-generate',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron-secret', (select value from private.lm_settings where key = 'cron_secret')),
    body := '{"trigger":"cron"}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);

-- Estado do agendador para o app (sem expor segredo)
create or replace function public.lm_scheduler_status() returns jsonb
language sql security definer set search_path = '' stable as $$
  select jsonb_build_object(
    'configured', exists (select 1 from cron.job where jobname = 'lucas-move-weekly' and active),
    'schedule', (select schedule from cron.job where jobname = 'lucas-move-weekly'),
    'last_tick_at', (select max(d.start_time) from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'lucas-move-weekly'),
    'last_tick_status', (select d.status from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'lucas-move-weekly' order by d.start_time desc limit 1)
  );
$$;
revoke all on function public.lm_scheduler_status() from public, anon;
grant execute on function public.lm_scheduler_status() to service_role;
