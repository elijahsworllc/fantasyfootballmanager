-- FFU outreach agent: tables for the post queue, templates, settings and ref visits.
-- Run once in Supabase → SQL editor (project uxqevvuqibqvypwpccjz). Safe to re-run.
-- Only the server (secret key) reads or writes these: row level security is on with no public policies.

create table if not exists ffu_post_templates (
  id          text primary key,              -- e.g. 'value-movers'
  name        text not null,
  kind        text not null default 'live',  -- 'live' (filled from FFU data) or 'library'
  approved    boolean not null default false, -- the format itself was approved in the Studio
  auto_post   boolean not null default true,  -- approved live posts go out without a per-post check
  paused      boolean not null default false,
  spec        jsonb not null default '{}',    -- day/time, platforms, caption patterns (outreach/templates.json)
  updated_at  timestamptz not null default now()
);

create table if not exists ffu_posts (
  id           uuid primary key default gen_random_uuid(),
  key          text unique,                  -- stable id: library item id, or '<template>:<week>' for live posts
  template_id  text,
  kind         text not null default 'library',   -- 'library' | 'live' | 'manual'
  status       text not null default 'pending',   -- pending | approved | rejected | posted | posted-with-errors | failed | dry-run | skipped
  title        text,                          -- short label for the Studio
  platforms    text[] not null default '{}',  -- x, threads, bluesky, instagram, facebook, tiktok, youtube, discord, reddit
  captions     jsonb not null default '{}',   -- { default: '...', x: '...', ... }
  media        jsonb not null default '[]',   -- [{ type: 'image'|'video', url, cover?, w, h, alt }]
  meta         jsonb not null default '{}',   -- youtube title, data snapshot, notes from the agent
  scheduled_at timestamptz,                   -- null = next free slot after approval
  results      jsonb not null default '{}',   -- per platform: { status, id, url, at, error, dry }
  notes        text,                          -- reviewer notes (what to change next time)
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz,
  posted_at    timestamptz
);
create index if not exists ffu_posts_status_time on ffu_posts (status, scheduled_at);

create table if not exists ffu_outreach_settings (
  key        text primary key,   -- kill_switch, cadence, discord_invite, atproto_did, status, review
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
insert into ffu_outreach_settings (key, value) values
  ('kill_switch', 'false'),
  ('cadence', '{"tz":"America/New_York","library":{"days":[0,1,2,3,4,5,6],"time":"12:30"},"review_every_weeks":2}')
on conflict (key) do nothing;

-- ref visits: ?ref=x links from the social bios and posts, counted per day (no personal data)
create table if not exists ffu_ref_hits (
  day  date not null,
  ref  text not null,
  kind text not null,          -- 'visit' (landed) | 'connect' (entered a Sleeper username)
  n    integer not null default 0,
  primary key (day, ref, kind)
);
create or replace function ffu_ref_hit(p_ref text, p_kind text) returns void language sql security definer as $$
  insert into ffu_ref_hits (day, ref, kind, n) values (current_date, left(p_ref, 24), left(p_kind, 12), 1)
  on conflict (day, ref, kind) do update set n = ffu_ref_hits.n + 1;
$$;
revoke all on function ffu_ref_hit(text, text) from public, anon, authenticated;
grant execute on function ffu_ref_hit(text, text) to service_role;

alter table ffu_post_templates enable row level security;
alter table ffu_posts enable row level security;
alter table ffu_outreach_settings enable row level security;
alter table ffu_ref_hits enable row level security;

-- media for posts: Instagram, Threads, Facebook and Buffer fetch images and videos from a public URL
insert into storage.buckets (id, name, public) values ('ffu-outreach', 'ffu-outreach', true)
on conflict (id) do update set public = true;
