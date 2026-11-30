-- Game-day alerts (Nov 29, 2026). Run once in Supabase → SQL Editor. Safe to run again.
-- 1) Private tables: only the server (service key) can read or write them.
create table if not exists public.push_subs (
  endpoint text primary key,
  sub jsonb not null,
  sleeper_user_id text not null,
  username text,
  last jsonb,
  sent jsonb default '{}'::jsonb,
  rosters jsonb,
  rosters_at timestamptz,
  fails int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.push_subs enable row level security;
create table if not exists public.push_config (key text primary key, value text not null);
alter table public.push_config enable row level security;
-- a random secret the scheduler sends with each call (made here, never copied anywhere)
insert into public.push_config (key, value)
values ('cron_secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- 2) The scheduler: every 3 minutes, ask the site to check for news. The site does nothing outside game windows.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
select cron.unschedule('ffu-push') where exists (select 1 from cron.job where jobname = 'ffu-push');
select cron.schedule('ffu-push', '*/3 * * * *', $$
  select net.http_post(
    url := 'https://fantasyfootballuniverse.com/api/push?op=run',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', (select value from public.push_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  )
$$);
