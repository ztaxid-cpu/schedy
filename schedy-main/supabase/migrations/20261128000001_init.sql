-- Schedy chat: realtime messages, reactions and polls.
-- Run once in the Supabase SQL Editor (or `supabase db push`) after
-- 20261128000001_init.sql. Safe to re-run.

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room text not null default 'general',
  author_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 4000),
  reply_to uuid references public.chat_messages (id) on delete set null,
  poll jsonb,
  reactions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_room_created_idx
  on public.chat_messages (room, created_at desc);

alter table public.chat_messages enable row level security;

revoke all on public.chat_messages from anon, authenticated;
grant select, insert on public.chat_messages to authenticated;
grant update (reactions, poll) on public.chat_messages to authenticated;

drop policy if exists chat_read on public.chat_messages;
create policy chat_read on public.chat_messages
  for select to authenticated using (true);

drop policy if exists chat_insert_own on public.chat_messages;
create policy chat_insert_own on public.chat_messages
  for insert to authenticated with check (author_id = auth.uid());

drop policy if exists chat_update_reactions on public.chat_messages;
create policy chat_update_reactions on public.chat_messages
  for update to authenticated using (true) with check (true);

alter publication supabase_realtime add table public.chat_messages;
