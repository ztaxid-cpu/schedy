-- Schedy account profiles, private workspaces, recovery tickets and rate limits.
-- Apply after 20261128000001_init.sql. Safe to re-run.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  username_lower text generated always as (lower(username)) stored,
  full_name text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  auth_email text not null unique,
  recovery_hash text,
  recovery_salt text,
  recovery_rotated_at timestamptz,
  must_change_password boolean not null default false,
  constraint profiles_username_length check (char_length(username) between 3 and 32),
  constraint profiles_full_name_length check (char_length(full_name) between 2 and 80)
);

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (username_lower);

create table if not exists public.workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.auth_attempts (
  bucket text primary key,
  hits integer not null default 0,
  window_started_at timestamptz not null default now()
);

create table if not exists public.recovery_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists recovery_tickets_user_idx
  on public.recovery_tickets (user_id);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_id uuid,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_idx
  on public.audit_log (created_at desc);

-- The Edge Functions use the service role for all privileged profile/auth work.
-- Browser clients are intentionally not granted access to profile internals.
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.auth_attempts enable row level security;
alter table public.recovery_tickets enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.auth_attempts from anon, authenticated;
revoke all on public.recovery_tickets from anon, authenticated;
revoke all on public.audit_log from anon, authenticated;
grant all on public.profiles to service_role;
grant all on public.auth_attempts to service_role;
grant all on public.recovery_tickets to service_role;
grant all on public.audit_log to service_role;

revoke all on public.workspaces from anon;
grant select, update on public.workspaces to authenticated;
grant all on public.workspaces to service_role;

drop policy if exists workspaces_select_own on public.workspaces;
create policy workspaces_select_own on public.workspaces
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists workspaces_update_own on public.workspaces;
create policy workspaces_update_own on public.workspaces
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Fixed-window rate counter. Only service_role may call this RPC.
create or replace function public.bump_attempt(p_bucket text, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_hits integer;
begin
  insert into public.auth_attempts (bucket, hits, window_started_at)
  values (p_bucket, 1, now())
  on conflict (bucket) do update
    set hits = case
      when public.auth_attempts.window_started_at <= now() - make_interval(secs => greatest(p_window_seconds, 1))
        then 1
      else public.auth_attempts.hits + 1
    end,
    window_started_at = case
      when public.auth_attempts.window_started_at <= now() - make_interval(secs => greatest(p_window_seconds, 1))
        then now()
      else public.auth_attempts.window_started_at
    end
  returning hits into current_hits;

  return current_hits;
end;
$$;

revoke all on function public.bump_attempt(text, integer) from public, anon, authenticated;
grant execute on function public.bump_attempt(text, integer) to service_role;
