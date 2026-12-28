-- KARMA Music Boost — schéma Supabase (offre gratuite, projet SÉPARÉ de Karma Village)
-- À coller dans Supabase > SQL Editor, puis "Run".
-- Modèle : un document JSON par utilisateur (app_state), protégé par RLS.
-- Chacun ne peut lire/écrire que sa propre ligne. Aucune donnée publique.

create table if not exists public.app_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

drop policy if exists "app_state_select_own" on public.app_state;
drop policy if exists "app_state_insert_own" on public.app_state;
drop policy if exists "app_state_update_own" on public.app_state;
drop policy if exists "app_state_delete_own" on public.app_state;

create policy "app_state_select_own" on public.app_state
  for select to authenticated using (auth.uid() = owner_id);
create policy "app_state_insert_own" on public.app_state
  for insert to authenticated with check (auth.uid() = owner_id);
create policy "app_state_update_own" on public.app_state
  for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "app_state_delete_own" on public.app_state
  for delete to authenticated using (auth.uid() = owner_id);

revoke all on public.app_state from anon;
grant select, insert, update, delete on public.app_state to authenticated;
