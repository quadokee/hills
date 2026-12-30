create extension if not exists pgcrypto;

create table if not exists public.seasons (
  id text primary key,
  title text not null,
  starts_on date not null,
  ends_on date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.nominees (
  id uuid primary key default gen_random_uuid(),
  season_id text not null references public.seasons(id) on delete cascade,
  nomination text not null,
  title text not null,
  artists text[] not null default '{}',
  features text[] not null default '{}',
  producers text[] not null default '{}',
  album text not null default '',
  cover_url text not null default '',
  source text not null default 'itunes',
  source_id text not null default '',
  release_date date,
  kind text not null default 'track',
  album_type text not null default '',
  track_count integer,
  status text not null default 'approved' check (status in ('approved', 'hidden', 'promoted')),
  created_at timestamptz not null default now(),
  unique (season_id, nomination, source, source_id)
);

create index if not exists nominees_season_nomination_idx on public.nominees (season_id, nomination, status);

create table if not exists public.write_ins (
  id uuid primary key default gen_random_uuid(),
  season_id text not null references public.seasons(id) on delete cascade,
  nomination text not null,
  title text not null,
  artists text[] not null default '{}',
  cover_url text not null default '',
  source text not null default 'itunes',
  source_id text not null default '',
  release_date date,
  kind text not null default 'track',
  album_type text not null default '',
  track_count integer,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'promoted')),
  voter_token text not null default '',
  created_at timestamptz not null default now(),
  unique (season_id, nomination, source, source_id)
);

create index if not exists write_ins_season_nomination_idx on public.write_ins (season_id, nomination, status);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  season_id text not null references public.seasons(id) on delete cascade,
  nomination text not null,
  nominee_id uuid references public.nominees(id) on delete cascade,
  write_in_id uuid references public.write_ins(id) on delete cascade,
  voter_token text not null,
  created_at timestamptz not null default now(),
  check ((nominee_id is not null)::int + (write_in_id is not null)::int = 1),
  unique (season_id, nomination, voter_token)
);

create index if not exists votes_season_nomination_idx on public.votes (season_id, nomination);
create index if not exists votes_nominee_idx on public.votes (nominee_id);
create index if not exists votes_write_in_idx on public.votes (write_in_id);

create or replace view public.vote_counts as
select
  season_id,
  nomination,
  coalesce(nominee_id::text, write_in_id::text) as target_id,
  case when nominee_id is not null then 'nominee' else 'write_in' end as target_type,
  count(*)::bigint as votes
from public.votes
group by season_id, nomination, nominee_id, write_in_id;

alter table public.seasons enable row level security;
alter table public.nominees enable row level security;
alter table public.write_ins enable row level security;
alter table public.votes enable row level security;

create policy "seasons read" on public.seasons for select using (true);
create policy "nominees read" on public.nominees for select using (status in ('approved', 'promoted'));
create policy "write_ins read" on public.write_ins for select using (status in ('approved', 'promoted'));

create policy "write_ins insert" on public.write_ins for insert with check (status = 'pending');
create policy "votes read own" on public.votes for select using (voter_token = current_setting('request.headers', true)::json->>'x-voter-token');
create policy "votes insert" on public.votes for insert with check (voter_token = current_setting('request.headers', true)::json->>'x-voter-token');
create policy "votes update own" on public.votes for update using (voter_token = current_setting('request.headers', true)::json->>'x-voter-token') with check (voter_token = current_setting('request.headers', true)::json->>'x-voter-token');

insert into public.seasons (id, title, starts_on, ends_on, is_active)
values ('2026', 'Hills 2026', '2026-01-01', '2026-12-31', true)
on conflict (id) do nothing;
