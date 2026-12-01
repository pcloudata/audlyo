-- Audlyo session calendar (manual core-host v1)
-- Apply via Supabase SQL editor or `supabase db push`.

-- Roles for hosts / speakers (listeners stay account-light)
create type public.app_role as enum (
  'listener',
  'speaker',
  'host',
  'core_host'
);

create type public.session_status as enum (
  'live',
  'upcoming',
  'pending_review',
  'ended'
);

create type public.speaker_application_status as enum (
  'pending',
  'approved',
  'declined'
);

-- Core / community hosts (magic-link auth_user_id when Auth is wired)
create table public.hosts (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  email text not null unique,
  display_name text not null,
  role public.app_role not null default 'host'
    check (role in ('host', 'core_host', 'speaker')),
  title text not null default 'Session Host',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index hosts_role_idx on public.hosts (role);
create index hosts_auth_user_id_idx on public.hosts (auth_user_id);

-- Calendar sessions: live / upcoming / pending_review / ended
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  title text not null,
  abstract text not null default '',
  category text not null,
  status public.session_status not null default 'pending_review',
  starts_at timestamptz not null,
  duration_min integer not null default 60 check (duration_min > 0),
  host_id uuid references public.hosts (id) on delete set null,
  host_name text not null,
  host_role text not null default 'Community Session Host',
  host_email text,
  speakers_count integer not null default 1 check (speakers_count >= 0),
  livekit_room_name text,
  -- 'core_host' creates go live/upcoming immediately; 'community' → pending_review
  created_by_path text not null default 'community'
    check (created_by_path in ('core_host', 'community')),
  approved_at timestamptz,
  approved_by uuid references public.hosts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sessions_status_starts_at_idx
  on public.sessions (status, starts_at);
create index sessions_host_id_idx on public.sessions (host_id);

-- Raise-hand / speaker step-up applications for a session
create table public.speaker_applications (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  name text not null,
  email text not null,
  profile_url text,
  pitch text not null default '',
  status public.speaker_application_status not null default 'pending',
  created_at timestamptz not null default now()
);

create index speaker_applications_session_idx
  on public.speaker_applications (session_id, status);

-- Remind Me (email via Supabase Auth / transactional mail later)
create table public.remind_me (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  unique (session_id, email)
);

create index remind_me_email_idx on public.remind_me (email);

-- updated_at helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger hosts_set_updated_at
  before update on public.hosts
  for each row execute function public.set_updated_at();

create trigger sessions_set_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

-- RLS: public read of approved calendar; writes via service role / authenticated hosts
alter table public.hosts enable row level security;
alter table public.sessions enable row level security;
alter table public.speaker_applications enable row level security;
alter table public.remind_me enable row level security;

-- Anyone can read core hosts (display) and published calendar rows
create policy hosts_public_read on public.hosts
  for select using (true);

create policy sessions_public_read on public.sessions
  for select using (
    status in ('live', 'upcoming', 'pending_review')
  );

-- Community can insert proposals (anon); service role bypasses RLS for approve/create
create policy sessions_anon_propose on public.sessions
  for insert
  with check (
    status = 'pending_review'
    and created_by_path = 'community'
  );

create policy speaker_applications_public_insert on public.speaker_applications
  for insert with check (true);

create policy speaker_applications_public_read on public.speaker_applications
  for select using (true);

create policy remind_me_public_insert on public.remind_me
  for insert with check (true);

create policy remind_me_public_select on public.remind_me
  for select using (true);

create policy remind_me_public_delete on public.remind_me
  for delete using (true);

comment on table public.sessions is
  'Audlyo calendar: core_host path → live/upcoming; community propose → pending_review until approved.';
comment on table public.remind_me is
  'v1 Remind Me emails; delivery via Supabase Auth / transactional mail.';
