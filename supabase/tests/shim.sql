do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; end if; end $$;
create schema auth; create schema extensions; create schema net;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb, is_anonymous boolean default false);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
create table net.calls (id serial, url text, body jsonb, at timestamptz default now());
create function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{}'::jsonb, timeout_milliseconds int default 5000) returns bigint
 language plpgsql security definer as $$ begin insert into net.calls(url, body) values (url, body); return 1; end $$;
grant usage on schema public to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated, anon, service_role;
alter default privileges in schema public grant all on functions to authenticated, anon, service_role;
create publication supabase_realtime;
-- old v1 shape to test the rename path
create table public.users (id uuid primary key, name text);
create table public.trips (id text primary key, name text);
create table public.trip_members (id text primary key, trip_id text references public.trips(id));
create table public.expenses (id text primary key, trip_id text references public.trips(id));
create table public.expense_splits (id text primary key, expense_id text references public.expenses(id));
alter publication supabase_realtime add table public.trips, public.trip_members, public.expenses, public.expense_splits;
insert into public.trips values ('old1','Old trip');
grant usage on schema net to authenticated; grant select, delete, truncate on net.calls to authenticated;
