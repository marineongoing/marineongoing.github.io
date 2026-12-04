-- Body (app body/) : une ligne par utilisatrice avec tout son carnet,
-- et un espace photos privé (avant / après, photo de profil). Idempotent.

create table if not exists public.cali_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  at bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.cali_state enable row level security;

-- Photos privées : dossier = identifiant de l'utilisatrice
insert into storage.buckets (id, name, public) values ('cali-photos', 'cali-photos', false)
on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='cali_state' and policyname='cali_state lecture') then
    create policy "cali_state lecture" on public.cali_state for select to authenticated using ((select auth.uid()) = user_id); end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='cali_state' and policyname='cali_state ajout') then
    create policy "cali_state ajout" on public.cali_state for insert to authenticated with check ((select auth.uid()) = user_id); end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='cali_state' and policyname='cali_state modif') then
    create policy "cali_state modif" on public.cali_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id); end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='cali photos lecture') then
    create policy "cali photos lecture" on storage.objects for select to authenticated using (bucket_id = 'cali-photos' and (storage.foldername(name))[1] = (select auth.uid())::text); end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='cali photos ajout') then
    create policy "cali photos ajout" on storage.objects for insert to authenticated with check (bucket_id = 'cali-photos' and (storage.foldername(name))[1] = (select auth.uid())::text); end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='cali photos modif') then
    create policy "cali photos modif" on storage.objects for update to authenticated using (bucket_id = 'cali-photos' and (storage.foldername(name))[1] = (select auth.uid())::text); end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='cali photos suppression') then
    create policy "cali photos suppression" on storage.objects for delete to authenticated using (bucket_id = 'cali-photos' and (storage.foldername(name))[1] = (select auth.uid())::text); end if;
end $$;
