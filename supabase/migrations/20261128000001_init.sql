-- Podio Lite — usernames and passwords without email addresses.
-- Run this once in the Supabase SQL editor (or with `supabase db push`).
-- Safe to re-run: every statement is idempotent.
--
-- Security model
--   profiles      one row per account; role/disabled/recovery hash are writable
--                 only by the service role (Edge Functions), never by the browser.
--   workspaces    one private JSON document per user; RLS user_id = auth.uid().
--   auth_attempts throttling buckets; RLS on, no policies → service role only.
--   recovery_tickets single-use, short-lived, stored as SHA-256 hashes.
--   audit_log     admin and account actions; service role only.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles --
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  username_lower text generated always as (lower(username)) stored,
  full_name text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  auth_email text not null,             -- internal identifier, never shown or returned
  recovery_hash text,                   -- PBKDF2-SHA256, base64
  recovery_salt text,                   -- base64, 16 random bytes
  recovery_rotated_at timestamptz,
  must_change_password boolean not null default false
);

create unique index if not exists profiles_username_lower_key on public.profiles (username_lower);
create index if not exists profiles_created_at_idx on public.profiles (created_at);

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Column-level privileges: the browser may read only these columns and may
-- change only its full name. Password hashes live in auth.users (bcrypt), and
-- recovery_hash / auth_email / role / disabled stay invisible to clients.
revoke all on public.profiles from anon, authenticated;
grant select (user_id, username, full_name, role, disabled, created_at, must_change_password)
  on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

create or replace function public.profiles_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('request.jwt.claim.role', true) = 'service_role' then
    return new;
  end if;

  if new.user_id is distinct from old.user_id
     or new.username is distinct from old.username
     or new.role is distinct from old.role
     or new.disabled is distinct from old.disabled
     or new.auth_email is distinct from old.auth_email
     or new.recovery_hash is distinct from old.recovery_hash
     or new.recovery_salt is distinct from old.recovery_salt
     or new.must_change_password is distinct from old.must_change_password then
    raise exception 'this column cannot be changed from the client';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- -------------------------------------------------------------- workspaces --
create table if not exists public.workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;

drop policy if exists workspaces_select_own on public.workspaces;
create policy workspaces_select_own on public.workspaces
  for select to authenticated using (user_id = auth.uid());

drop policy if exists workspaces_insert_own on public.workspaces;
create policy workspaces_insert_own on public.workspaces
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists workspaces_update_own on public.workspaces;
create policy workspaces_update_own on public.workspaces
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists workspaces_delete_own on public.workspaces;
create policy workspaces_delete_own on public.workspaces
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.workspaces from anon, authenticated;
grant select, insert, update, delete on public.workspaces to authenticated;

create or replace function public.workspaces_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.revision := coalesce(old.revision, 0) + 1;
  return new;
end;
$$;

drop trigger if exists workspaces_touch on public.workspaces;
create trigger workspaces_touch before update on public.workspaces
  for each row execute function public.workspaces_touch();

-- ----------------------------------------------------------- auth_attempts --
create table if not exists public.auth_attempts (
  bucket text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (bucket, window_start)
);

alter table public.auth_attempts enable row level security;
revoke all on public.auth_attempts from anon, authenticated;

-- Atomic counter used by every rate-limited endpoint.
create or replace function public.bump_attempt(p_bucket text, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  w timestamptz;
  c integer;
begin
  if p_window_seconds is null or p_window_seconds < 1 then
    p_window_seconds := 300;
  end if;

  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.auth_attempts (bucket, window_start, count)
  values (p_bucket, w, 1)
  on conflict (bucket, window_start)
    do update set count = public.auth_attempts.count + 1
  returning count into c;

  delete from public.auth_attempts where window_start < now() - interval '2 days';

  return c;
end;
$$;

revoke all on function public.bump_attempt(text, integer) from anon, authenticated;

-- --------------------------------------------------------- recovery_tickets --
create table if not exists public.recovery_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.recovery_tickets enable row level security;
revoke all on public.recovery_tickets from anon, authenticated;
create index if not exists recovery_tickets_user_idx on public.recovery_tickets (user_id);

-- ----------------------------------------------------------------- audit_log --
create table if not exists public.audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target_id uuid,
  detail jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);

-- ------------------------------------------------------- seed the first admin --
-- After you register your own account, promote it once (replace the username):
--   update public.profiles set role = 'admin' where username_lower = 'yourname';
