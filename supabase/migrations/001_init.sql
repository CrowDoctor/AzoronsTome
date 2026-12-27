-- 001_init.sql  (safe to run more than once; never drops or deletes data)
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.schema_migrations(version int primary key, name text not null, applied_at timestamptz not null default now());
create table if not exists public.vaults(id uuid primary key default gen_random_uuid(), key_hash bytea not null unique, created_at timestamptz not null default now());
create table if not exists public.vault_members(vault_id uuid references public.vaults on delete cascade, user_id uuid references auth.users on delete cascade, added_at timestamptz not null default now(), primary key(vault_id,user_id));
create table if not exists public.vault_docs(
  vault_id uuid references public.vaults on delete cascade, coll text not null check (coll in ('creatures','gallery','settings')), id text not null,
  data jsonb not null, schema_version int not null default 1, updated_at timestamptz not null default clock_timestamp(), deleted_at timestamptz,
  primary key(vault_id,coll,id));
alter table public.vaults enable row level security;          -- no policies = nobody can read it directly
alter table public.vault_members enable row level security;
alter table public.vault_docs enable row level security;
alter table public.schema_migrations enable row level security;
revoke all on all tables in schema public from anon, authenticated;
-- Also stop future tables/functions from being exposed to the public API by default (least privilege):
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
grant select on public.vault_members, public.vault_docs to authenticated;
drop policy if exists own_membership on public.vault_members;
create policy own_membership on public.vault_members for select to authenticated using (user_id = auth.uid());
drop policy if exists member_read on public.vault_docs;
create policy member_read on public.vault_docs for select to authenticated
  using (exists (select 1 from public.vault_members m where m.vault_id = vault_docs.vault_id and m.user_id = auth.uid()));
-- Writes happen ONLY through these functions (no insert/update/delete policies exist).
create or replace function public.vault_create(p_key text) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid; begin
  if auth.uid() is null or length(p_key) < 20 then raise exception 'invalid request'; end if;
  insert into public.vaults(key_hash) values (extensions.digest(p_key,'sha256')) returning id into v;
  insert into public.vault_members(vault_id,user_id) values (v,auth.uid()); return v; end $$;
create or replace function public.vault_claim(p_key text) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid; begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into v from public.vaults where key_hash = extensions.digest(p_key,'sha256');
  if v is null then raise exception 'unknown recovery key'; end if;
  insert into public.vault_members(vault_id,user_id) values (v,auth.uid()) on conflict do nothing; return v; end $$;
create or replace function public.vault_put(p_vault uuid,p_coll text,p_id text,p_data jsonb,p_base timestamptz,p_deleted boolean default false,p_force boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.vault_docs; t timestamptz := clock_timestamp(); begin
  if not exists (select 1 from public.vault_members where vault_id=p_vault and user_id=auth.uid()) then raise exception 'not a member'; end if;
  select * into r from public.vault_docs where vault_id=p_vault and coll=p_coll and id=p_id for update;
  if found and not p_force and (p_base is null or r.updated_at <> p_base) then
    return jsonb_build_object('conflict',true,'remote',jsonb_build_object('data',r.data,'updated_at',r.updated_at,'deleted',r.deleted_at is not null)); end if;
  insert into public.vault_docs(vault_id,coll,id,data,updated_at,deleted_at) values (p_vault,p_coll,p_id,p_data,t,case when p_deleted then t end)
  on conflict (vault_id,coll,id) do update set data=excluded.data, updated_at=t, deleted_at=excluded.deleted_at;
  return jsonb_build_object('ok',true,'updated_at',t); end $$;
create or replace function public.vault_purge(p_vault uuid,p_coll text,p_id text) returns void language plpgsql security definer set search_path='' as $$
begin delete from public.vault_docs d where d.vault_id=p_vault and d.coll=p_coll and d.id=p_id and d.deleted_at is not null
  and exists (select 1 from public.vault_members where vault_id=p_vault and user_id=auth.uid()); end $$;
revoke all on function public.vault_create(text), public.vault_claim(text), public.vault_put(uuid,text,text,jsonb,timestamptz,boolean,boolean), public.vault_purge(uuid,text,text) from public, anon;
grant execute on function public.vault_create(text), public.vault_claim(text), public.vault_put(uuid,text,text,jsonb,timestamptz,boolean,boolean), public.vault_purge(uuid,text,text) to authenticated;
insert into public.schema_migrations(version,name) values (1,'init') on conflict do nothing;
