-- =====================================================================
-- FAIRPAY v2 — secure multi-device backend
-- Run once in Supabase Dashboard → SQL Editor → New query → Run.
--
-- Safe to run on the old v1 database: old tables are RENAMED to *_v1
-- (nothing is deleted), then the new tables are created.
-- Safe to re-run: every statement is idempotent.
-- =====================================================================

set client_min_messages = warning;
create extension if not exists pgcrypto;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------
-- 0. Keep v1 data (rename instead of drop)
-- ---------------------------------------------------------------------
do $$
begin
  -- v1 trips used TEXT ids; v2 uses UUID. Detect v1 by column type.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'trips'
      and column_name = 'id' and data_type = 'text'
  ) then
    alter table if exists public.expense_splits rename to expense_splits_v1;
    alter table if exists public.expenses       rename to expenses_v1;
    alter table if exists public.trip_members   rename to trip_members_v1;
    alter table if exists public.trips          rename to trips_v1;
  end if;
  if to_regclass('public.users') is not null and to_regclass('public.users_v1') is null then
    alter table public.users rename to users_v1;
  end if;
end $$;

-- v1 tables were world-readable. Lock them down completely.
do $$
declare t text;
begin
  foreach t in array array['trips_v1','trip_members_v1','expenses_v1','expense_splits_v1','users_v1'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists "Trips access policy" on public.%I', t);
      execute format('drop policy if exists "Trip members policy" on public.%I', t);
      execute format('drop policy if exists "Expenses policy" on public.%I', t);
      execute format('drop policy if exists "Splits policy" on public.%I', t);
      execute format('drop policy if exists "Users view own profile" on public.%I', t);
      execute format('drop policy if exists "Users update own profile" on public.%I', t);
      execute format('drop policy if exists "Users can read own onboarding data" on public.%I', t);
      execute format('drop policy if exists "Users can update own onboarding data" on public.%I', t);
      begin
        execute format('alter publication supabase_realtime drop table public.%I', t);
      exception when others then null;
      end;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  display_name     text not null default 'Friend' check (char_length(display_name) between 1 and 60),
  avatar_url       text,
  country          text check (country is null or country ~ '^[A-Z]{2}$'),
  default_currency text not null default 'INR' check (default_currency ~ '^[A-Z]{3}$'),
  payment_methods  jsonb not null default '[]'::jsonb check (jsonb_typeof(payment_methods) = 'array'),
  phone            text check (phone is null or char_length(phone) <= 20),
  onboarding       jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.trips (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  purpose     text check (purpose is null or char_length(purpose) <= 60),
  currency    text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6,10}$'),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.trip_members (
  id              uuid primary key default gen_random_uuid(),
  trip_id         uuid not null references public.trips(id) on delete cascade,
  user_id         uuid references auth.users(id) on delete set null,
  display_name    text not null check (char_length(display_name) between 1 and 60),
  avatar_url      text,
  payment_methods jsonb not null default '[]'::jsonb check (jsonb_typeof(payment_methods) = 'array'),
  phone           text check (phone is null or char_length(phone) <= 20),
  role            text not null default 'member' check (role in ('owner','member')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  left_at         timestamptz
);
create unique index if not exists trip_members_trip_user_uq
  on public.trip_members(trip_id, user_id) where user_id is not null;
create index if not exists trip_members_user_idx on public.trip_members(user_id);
create index if not exists trip_members_trip_idx on public.trip_members(trip_id);

create table if not exists public.expenses (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 80),
  amount     numeric(14,2) not null check (amount > 0 and amount < 1000000000),
  currency   text not null check (currency ~ '^[A-Z]{3}$'),
  -- multiply amount by fx_rate to get the trip currency
  fx_rate    numeric(20,10) not null default 1 check (fx_rate > 0),
  paid_by    uuid not null references public.trip_members(id) on delete restrict,
  tag        text check (tag is null or char_length(tag) <= 30),
  note       text check (note is null or char_length(note) <= 500),
  spent_at   timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists expenses_trip_idx on public.expenses(trip_id, spent_at desc);

create table if not exists public.expense_splits (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  trip_id    uuid not null references public.trips(id) on delete cascade,
  member_id  uuid not null references public.trip_members(id) on delete restrict,
  amount     numeric(14,2) not null check (amount >= 0),
  -- unpaid → marked (debtor says "I paid") → paid (payer confirmed, or payer marked it)
  status     text not null default 'unpaid' check (status in ('unpaid','marked','paid')),
  marked_at  timestamptz,
  paid_at    timestamptz,
  updated_at timestamptz not null default now(),
  primary key (expense_id, member_id)
);
create index if not exists expense_splits_trip_idx on public.expense_splits(trip_id);
create index if not exists expense_splits_member_idx on public.expense_splits(member_id);

-- Whole-balance settle-ups ("Karan paid Vikas ₹1,200")
create table if not exists public.settlements (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.trips(id) on delete cascade,
  from_member  uuid not null references public.trip_members(id) on delete restrict,
  to_member    uuid not null references public.trip_members(id) on delete restrict,
  amount       numeric(14,2) not null check (amount > 0),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  check (from_member <> to_member)
);
create index if not exists settlements_trip_idx on public.settlements(trip_id);

create table if not exists public.push_tokens (
  token      text primary key check (char_length(token) <= 200),
  user_id    uuid not null references auth.users(id) on delete cascade,
  platform   text check (platform in ('ios','android','web')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens(user_id);

-- ---------------------------------------------------------------------
-- 2. Helpers
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','trips','trip_members','expenses','expense_splits','settlements'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$I', t);
    execute format('create trigger touch_%1$s before update on public.%1$I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

create or replace function public.is_trip_member(p_trip uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip and user_id = auth.uid() and left_at is null
  );
$$;

create or replace function public.shares_trip_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.trip_members a
    join public.trip_members b on b.trip_id = a.trip_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

create or replace function public.make_invite_code() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.trips where invite_code = code);
  end loop;
  return code;
end $$;

-- A member may not hijack another person's identity: user_id can only
-- go from NULL to the caller (claiming a placeholder) or stay unchanged.
create or replace function public.guard_member_update() returns trigger
language plpgsql as $$
begin
  if new.user_id is distinct from old.user_id then
    if not (old.user_id is null and new.user_id = auth.uid())
       and not (new.user_id is null and old.user_id = auth.uid()) then
      raise exception 'cannot change member identity';
    end if;
  end if;
  if new.trip_id <> old.trip_id then
    raise exception 'cannot move member between groups';
  end if;
  return new;
end $$;
drop trigger if exists guard_member_update on public.trip_members;
create trigger guard_member_update before update on public.trip_members
  for each row when (auth.uid() is not null) execute function public.guard_member_update();

-- Splits must belong to the same trip as their expense and member.
create or replace function public.guard_split() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from public.expenses e where e.id = new.expense_id and e.trip_id = new.trip_id)
     or not exists (select 1 from public.trip_members m where m.id = new.member_id and m.trip_id = new.trip_id) then
    raise exception 'split does not belong to this group';
  end if;
  return new;
end $$;
drop trigger if exists guard_split on public.expense_splits;
create trigger guard_split before insert or update on public.expense_splits
  for each row execute function public.guard_split();

create or replace function public.guard_expense() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from public.trip_members m where m.id = new.paid_by and m.trip_id = new.trip_id) then
    raise exception 'payer is not in this group';
  end if;
  return new;
end $$;
drop trigger if exists guard_expense on public.expenses;
create trigger guard_expense before insert or update on public.expenses
  for each row execute function public.guard_expense();

create or replace function public.guard_settlement() returns trigger
language plpgsql as $$
begin
  if (select count(*) from public.trip_members m
      where m.trip_id = new.trip_id and m.id in (new.from_member, new.to_member)) <> 2 then
    raise exception 'settlement members are not in this group';
  end if;
  return new;
end $$;
drop trigger if exists guard_settlement on public.settlements;
create trigger guard_settlement before insert or update on public.settlements
  for each row execute function public.guard_settlement();

-- Auto-create a profile for every new auth user (incl. anonymous).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''),
             nullif(new.raw_user_meta_data->>'name', ''),
             'Friend'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 3. Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.trips          enable row level security;
alter table public.trip_members   enable row level security;
alter table public.expenses       enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements    enable row level security;
alter table public.push_tokens    enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_trip_with(id));
drop policy if exists profiles_upsert on public.profiles;
create policy profiles_upsert on public.profiles for insert to authenticated
  with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- trips: created only through create_trip(); visible/editable to members
drop policy if exists trips_select on public.trips;
create policy trips_select on public.trips for select to authenticated
  using (public.is_trip_member(id));
drop policy if exists trips_update on public.trips;
create policy trips_update on public.trips for update to authenticated
  using (public.is_trip_member(id)) with check (public.is_trip_member(id));
drop policy if exists trips_delete on public.trips;
create policy trips_delete on public.trips for delete to authenticated
  using (exists (select 1 from public.trip_members m
                 where m.trip_id = trips.id and m.user_id = auth.uid() and m.role = 'owner'));

drop policy if exists members_select on public.trip_members;
create policy members_select on public.trip_members for select to authenticated
  using (public.is_trip_member(trip_id));
-- Members can add friends who are not on the app yet (placeholders)
drop policy if exists members_insert on public.trip_members;
create policy members_insert on public.trip_members for insert to authenticated
  with check (public.is_trip_member(trip_id) and user_id is null and role = 'member');
drop policy if exists members_update on public.trip_members;
create policy members_update on public.trip_members for update to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
drop policy if exists members_delete on public.trip_members;
create policy members_delete on public.trip_members for delete to authenticated
  using (public.is_trip_member(trip_id) and user_id is null);

drop policy if exists expenses_all on public.expenses;
create policy expenses_all on public.expenses for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));

drop policy if exists splits_all on public.expense_splits;
create policy splits_all on public.expense_splits for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));

drop policy if exists settlements_all on public.settlements;
create policy settlements_all on public.settlements for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));

drop policy if exists push_tokens_own on public.push_tokens;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 4. Push notifications (Expo push API via pg_net — no server to deploy)
-- ---------------------------------------------------------------------
create or replace function public.push_to_members(
  p_trip uuid, p_member_ids uuid[], p_title text, p_body text, p_data jsonb
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  msgs jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'to', pt.token, 'title', p_title, 'body', p_body,
           'sound', 'default', 'channelId', 'default',
           'data', p_data || jsonb_build_object('tripId', p_trip))), '[]'::jsonb)
    into msgs
  from public.trip_members m
  join public.push_tokens pt on pt.user_id = m.user_id
  where m.trip_id = p_trip
    and m.id = any(p_member_ids)
    and m.user_id is not null
    and m.user_id is distinct from auth.uid();

  if jsonb_array_length(msgs) > 0 then
    perform net.http_post(
      url     := 'https://exp.host/--/api/v2/push/send',
      body    := msgs,
      headers := '{"Content-Type":"application/json","Accept":"application/json"}'::jsonb
    );
  end if;
exception when others then
  -- never block a money write because a notification failed
  raise warning 'push_to_members failed: %', sqlerrm;
end $$;
revoke all on function public.push_to_members(uuid, uuid[], text, text, jsonb) from public, anon, authenticated;

create or replace function public.fmt_money(p_amount numeric, p_currency text) returns text
language sql immutable as $$
  select case p_currency
    when 'INR' then '₹' when 'USD' then '$' when 'EUR' then '€' when 'GBP' then '£'
    when 'JPY' then '¥' when 'AUD' then 'A$' when 'CAD' then 'C$' when 'SGD' then 'S$'
    when 'AED' then 'AED ' when 'BRL' then 'R$' else p_currency || ' ' end
    || to_char(p_amount, 'FM999G999G999G990D00');
$$;

-- ---------------------------------------------------------------------
-- 5. RPCs (all writes that need atomicity or cross-row checks)
-- ---------------------------------------------------------------------

-- Create a group + its owner member in one go. Client supplies the ids
-- so offline-created groups keep the same id after sync (idempotent).
create or replace function public.create_trip(
  p_id uuid, p_name text, p_purpose text, p_currency text,
  p_member_id uuid, p_display_name text, p_payment_methods jsonb default '[]'::jsonb
) returns public.trips
language plpgsql security definer set search_path = public as $$
declare t public.trips;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;

  select * into t from public.trips where id = p_id;
  if found then
    if not public.is_trip_member(p_id) then raise exception 'not allowed'; end if;
    return t;
  end if;

  insert into public.trips (id, name, purpose, currency, invite_code, created_by)
  values (p_id, trim(p_name), nullif(trim(coalesce(p_purpose, '')), ''),
          upper(coalesce(p_currency, 'INR')), public.make_invite_code(), auth.uid())
  returning * into t;

  insert into public.trip_members (id, trip_id, user_id, display_name, payment_methods, role)
  values (p_member_id, t.id, auth.uid(), coalesce(nullif(trim(p_display_name), ''), 'Me'),
          coalesce(p_payment_methods, '[]'::jsonb), 'owner');
  return t;
end $$;

-- What a guest sees before joining (name + people they can "be")
create or replace function public.invite_preview(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t public.trips;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into t from public.trips where invite_code = upper(trim(p_code));
  if not found then return null; end if;
  return jsonb_build_object(
    'trip_id', t.id,
    'name', t.name,
    'purpose', t.purpose,
    'currency', t.currency,
    'already_member', public.is_trip_member(t.id),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
                   'id', m.id, 'display_name', m.display_name,
                   'claimed', m.user_id is not null) order by m.created_at), '[]'::jsonb)
                from public.trip_members m where m.trip_id = t.id and m.left_at is null)
  );
end $$;

-- Join with a code. Optionally "I am Karan" → claim that placeholder.
create or replace function public.join_trip(
  p_code text, p_claim_member_id uuid default null,
  p_display_name text default null, p_payment_methods jsonb default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  t public.trips;
  existing uuid;
  me_name text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into t from public.trips where invite_code = upper(trim(p_code));
  if not found then raise exception 'invalid invite code'; end if;

  select id into existing from public.trip_members where trip_id = t.id and user_id = auth.uid();
  if existing is not null then
    update public.trip_members set left_at = null where id = existing;
    return t.id;
  end if;

  select display_name into me_name from public.profiles where id = auth.uid();
  me_name := coalesce(nullif(trim(p_display_name), ''), me_name, 'Friend');

  if p_claim_member_id is not null then
    update public.trip_members
       set user_id = auth.uid(),
           payment_methods = case when coalesce(jsonb_array_length(p_payment_methods), 0) > 0
                                  then p_payment_methods else payment_methods end
     where id = p_claim_member_id and trip_id = t.id and user_id is null;
    if found then return t.id; end if;
  end if;

  insert into public.trip_members (trip_id, user_id, display_name, payment_methods, role)
  values (t.id, auth.uid(), me_name, coalesce(p_payment_methods, '[]'::jsonb), 'member');

  perform public.push_to_members(
    t.id,
    array(select id from public.trip_members where trip_id = t.id and user_id is not null),
    t.name, me_name || ' joined the group 👋', jsonb_build_object('type', 'member_joined'));
  return t.id;
end $$;

-- Add (or re-sync) an expense with its splits atomically, then push
-- "you owe X" to everyone in the split who has the app.
create or replace function public.upsert_expense(p_expense jsonb, p_splits jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := (p_expense->>'id')::uuid;
  v_trip uuid := (p_expense->>'trip_id')::uuid;
  v_is_new boolean;
  v_total numeric;
  v_amount numeric := (p_expense->>'amount')::numeric;
  e public.expenses;
  payer_name text;
  trip_name text;
  s jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not public.is_trip_member(v_trip) then raise exception 'not a member of this group'; end if;
  if jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'an expense needs at least one person to split with';
  end if;

  select coalesce(sum((x->>'amount')::numeric), 0) into v_total from jsonb_array_elements(p_splits) x;
  if abs(v_total - v_amount) > 0.05 then
    raise exception 'splits (%) do not add up to the amount (%)', v_total, v_amount;
  end if;

  v_is_new := not exists (select 1 from public.expenses where id = v_id);
  if not v_is_new and not exists (select 1 from public.expenses where id = v_id and trip_id = v_trip) then
    raise exception 'not allowed';
  end if;

  insert into public.expenses (id, trip_id, title, amount, currency, fx_rate, paid_by, tag, note, spent_at, created_by)
  values (v_id, v_trip, trim(p_expense->>'title'), v_amount,
          upper(p_expense->>'currency'),
          coalesce((p_expense->>'fx_rate')::numeric, 1),
          (p_expense->>'paid_by')::uuid,
          nullif(trim(coalesce(p_expense->>'tag', '')), ''),
          nullif(trim(coalesce(p_expense->>'note', '')), ''),
          coalesce((p_expense->>'spent_at')::timestamptz, now()),
          auth.uid())
  on conflict (id) do update set
    title = excluded.title, amount = excluded.amount, currency = excluded.currency,
    fx_rate = excluded.fx_rate, paid_by = excluded.paid_by, tag = excluded.tag,
    note = excluded.note, spent_at = excluded.spent_at, deleted_at = null
  returning * into e;

  -- Replace splits, but keep payment progress for people still in the split
  delete from public.expense_splits
   where expense_id = v_id
     and member_id not in (select (x->>'member_id')::uuid from jsonb_array_elements(p_splits) x);

  for s in select * from jsonb_array_elements(p_splits) loop
    insert into public.expense_splits (expense_id, trip_id, member_id, amount, status, paid_at)
    values (v_id, v_trip, (s->>'member_id')::uuid, (s->>'amount')::numeric,
            case when (s->>'member_id')::uuid = e.paid_by then 'paid' else 'unpaid' end,
            case when (s->>'member_id')::uuid = e.paid_by then now() end)
    on conflict (expense_id, member_id) do update set
      amount = excluded.amount,
      status = case
                 when excluded.member_id = e.paid_by then 'paid'
                 when expense_splits.amount <> excluded.amount then 'unpaid'
                 else expense_splits.status end,
      paid_at = case
                 when excluded.member_id = e.paid_by then coalesce(expense_splits.paid_at, now())
                 when expense_splits.amount <> excluded.amount then null
                 else expense_splits.paid_at end;
  end loop;

  if v_is_new then
    select display_name into payer_name from public.trip_members where id = e.paid_by;
    select name into trip_name from public.trips where id = v_trip;
    -- one personalised push per debtor
    for s in select * from jsonb_array_elements(p_splits) loop
      if (s->>'member_id')::uuid <> e.paid_by and (s->>'amount')::numeric > 0 then
        perform public.push_to_members(
          v_trip, array[(s->>'member_id')::uuid],
          trip_name,
          payer_name || ' paid ' || public.fmt_money(e.amount, e.currency) || ' for ' || e.title
            || '. Your share: ' || public.fmt_money((s->>'amount')::numeric, e.currency),
          jsonb_build_object('type', 'expense_added', 'expenseId', v_id));
      end if;
    end loop;
  end if;

  return v_id;
end $$;

-- Debtor: "I paid"  → status marked, payer gets a push to confirm.
-- Payer (or anyone, for friends not on the app): mark as paid directly.
create or replace function public.set_split_status(
  p_expense uuid, p_member uuid, p_status text
) returns text
language plpgsql security definer set search_path = public as $$
declare
  e public.expenses;
  sp public.expense_splits;
  debtor public.trip_members;
  payer public.trip_members;
  me_is_payer boolean;
  final_status text := p_status;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_status not in ('unpaid','marked','paid') then raise exception 'bad status'; end if;

  select * into e from public.expenses where id = p_expense and deleted_at is null;
  if not found or not public.is_trip_member(e.trip_id) then raise exception 'not allowed'; end if;
  select * into sp from public.expense_splits where expense_id = p_expense and member_id = p_member;
  if not found then raise exception 'person is not in this split'; end if;
  select * into debtor from public.trip_members where id = p_member;
  select * into payer  from public.trip_members where id = e.paid_by;
  me_is_payer := payer.user_id is not distinct from auth.uid();

  -- Only the payer, the debtor themself, or (if the payer is not on the
  -- app) any member may change a share's status.
  if not me_is_payer
     and debtor.user_id is distinct from auth.uid()
     and payer.user_id is not null then
    raise exception 'only % or % can update this payment', payer.display_name, debtor.display_name;
  end if;

  -- A debtor who is on the app can only claim "marked"; the payer confirms.
  if p_status = 'paid' and not me_is_payer and payer.user_id is not null then
    final_status := 'marked';
  end if;

  update public.expense_splits
     set status = final_status,
         marked_at = case when final_status = 'marked' then now() else marked_at end,
         paid_at   = case when final_status = 'paid' then now() else null end
   where expense_id = p_expense and member_id = p_member;

  if final_status = 'marked' then
    perform public.push_to_members(e.trip_id, array[payer.id],
      'Payment to confirm',
      debtor.display_name || ' says they paid you ' || public.fmt_money(sp.amount, e.currency)
        || ' for ' || e.title || '. Tap to confirm.',
      jsonb_build_object('type', 'payment_marked', 'expenseId', e.id, 'memberId', p_member));
  elsif final_status = 'paid' and me_is_payer and sp.status = 'marked' then
    perform public.push_to_members(e.trip_id, array[debtor.id],
      'Payment confirmed ✅',
      payer.display_name || ' confirmed your ' || public.fmt_money(sp.amount, e.currency)
        || ' for ' || e.title,
      jsonb_build_object('type', 'payment_confirmed', 'expenseId', e.id));
  elsif final_status = 'unpaid' and me_is_payer and sp.status = 'marked' then
    perform public.push_to_members(e.trip_id, array[debtor.id],
      'Payment not received',
      payer.display_name || ' has not received your ' || public.fmt_money(sp.amount, e.currency)
        || ' for ' || e.title || ' yet.',
      jsonb_build_object('type', 'payment_rejected', 'expenseId', e.id));
  end if;
  return final_status;
end $$;

-- Nudge everyone who still owes on an expense (rate-limited by client UI)
create or replace function public.remind_unpaid(p_expense uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  e public.expenses; payer_name text; n int := 0; r record;
begin
  select * into e from public.expenses where id = p_expense and deleted_at is null;
  if not found or not public.is_trip_member(e.trip_id) then raise exception 'not allowed'; end if;
  select display_name into payer_name from public.trip_members where id = e.paid_by;
  for r in select member_id, amount from public.expense_splits
           where expense_id = p_expense and status = 'unpaid' and member_id <> e.paid_by loop
    perform public.push_to_members(e.trip_id, array[r.member_id],
      'Friendly reminder 🔔',
      'You owe ' || payer_name || ' ' || public.fmt_money(r.amount, e.currency) || ' for ' || e.title,
      jsonb_build_object('type', 'reminder', 'expenseId', e.id));
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.leave_trip(p_trip uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.trip_members set left_at = now()
   where trip_id = p_trip and user_id = auth.uid();
end $$;

-- App Store / Play Store require in-app account deletion.
-- Member rows stay (so friends' balances don't break) but are unlinked.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  update public.trip_members set user_id = null, phone = null where user_id = uid;
  delete from public.push_tokens where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end $$;

revoke all on function public.create_trip(uuid, text, text, text, uuid, text, jsonb) from public, anon;
revoke all on function public.invite_preview(text) from public, anon;
revoke all on function public.join_trip(text, uuid, text, jsonb) from public, anon;
revoke all on function public.upsert_expense(jsonb, jsonb) from public, anon;
revoke all on function public.set_split_status(uuid, uuid, text) from public, anon;
revoke all on function public.remind_unpaid(uuid) from public, anon;
revoke all on function public.leave_trip(uuid) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.create_trip(uuid, text, text, text, uuid, text, jsonb) to authenticated;
grant execute on function public.invite_preview(text) to authenticated;
grant execute on function public.join_trip(text, uuid, text, jsonb) to authenticated;
grant execute on function public.upsert_expense(jsonb, jsonb) to authenticated;
grant execute on function public.set_split_status(uuid, uuid, text) to authenticated;
grant execute on function public.remind_unpaid(uuid) to authenticated;
grant execute on function public.leave_trip(uuid) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.is_trip_member(uuid) from public, anon;
revoke all on function public.shares_trip_with(uuid) from public, anon;
grant execute on function public.is_trip_member(uuid) to authenticated;
grant execute on function public.shares_trip_with(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Realtime (RLS applies: users only receive rows of their groups)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['trips','trip_members','expenses','expense_splits','settlements'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- Done ✅
