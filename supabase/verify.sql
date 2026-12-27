-- verify.sql: read-only checks. Paste into the SQL Editor after running 001_init.sql.
-- 1) Every table must show rls_enabled = true
select c.relname as table_name, c.relrowsecurity as rls_enabled from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by 1;
-- 2) Rights of the public/anonymous roles on tables: expect ONLY select on vault_docs and vault_members for "authenticated"
select grantee, table_name, privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated') order by 1,2,3;
-- 3) Policies: expect member_read (vault_docs) and own_membership (vault_members), both SELECT only
select tablename, policyname, cmd from pg_policies where schemaname='public' order by 1,2;
-- 4) Applied migrations
select * from public.schema_migrations order by version;
-- 5) How much data is stored (rows are never deleted by the website, only marked)
select coll, count(*) filter (where deleted_at is null) as active, count(*) filter (where deleted_at is not null) as in_trash from public.vault_docs group by coll order by coll;
