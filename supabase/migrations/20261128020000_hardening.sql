-- =====================================================================
-- Security hardening. Run AFTER 20261128000000_fairpay_v2.sql and
-- 20261128010000_finish_trip.sql. Safe to re-run.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Members: nobody can edit another app user's row, or any role.
--    (Friends who are not on the app yet stay editable by the group.)
-- ---------------------------------------------------------------------
create or replace function public.guard_member_update() returns trigger
language plpgsql as $$
begin
  if new.user_id is distinct from old.user_id then
    if not (old.user_id is null and new.user_id = auth.uid())
       and not (new.user_id is null and old.user_id = auth.uid()) then
      raise exception 'cannot change member identity';
    end if;
  end if;
  if new.id <> old.id or new.trip_id <> old.trip_id then
    raise exception 'cannot move member between groups';
  end if;
  if new.role is distinct from old.role then
    raise exception 'cannot change member role';
  end if;
  -- without this, anyone in a group could swap a friend's UPI ID for their own
  if old.user_id is not null and old.user_id <> auth.uid()
     and (new.payment_methods is distinct from old.payment_methods
          or new.display_name is distinct from old.display_name
          or new.avatar_url  is distinct from old.avatar_url
          or new.phone       is distinct from old.phone
          or new.left_at     is distinct from old.left_at) then
    raise exception 'only % can change their own details', old.display_name;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 2. Groups: invite code and creator are fixed; only the owner finishes.
-- ---------------------------------------------------------------------
create or replace function public.guard_trip_update() returns trigger
language plpgsql as $$
begin
  if new.id <> old.id or new.invite_code <> old.invite_code
     or (new.created_by is distinct from old.created_by and new.created_by is not null) then
    raise exception 'this group field cannot be changed';
  end if;
  if new.finished_at is distinct from old.finished_at and not exists (
    select 1 from public.trip_members
     where trip_id = old.id and user_id = auth.uid() and role = 'owner' and left_at is null
  ) then
    raise exception 'only the group owner can finish a trip';
  end if;
  return new;
end $$;
drop trigger if exists guard_trip_update on public.trips;
create trigger guard_trip_update before update on public.trips
  for each row when (auth.uid() is not null) execute function public.guard_trip_update();

-- ---------------------------------------------------------------------
-- 3. Money rows are written only through the checked functions.
--    The app writes expenses with upsert_expense(), statuses with
--    set_split_status(), and deletes by setting deleted_at.
-- ---------------------------------------------------------------------
drop policy if exists splits_all on public.expense_splits;
drop policy if exists splits_select on public.expense_splits;
create policy splits_select on public.expense_splits for select to authenticated
  using (public.is_trip_member(trip_id));
revoke insert, update, delete on public.expense_splits from anon, authenticated;

revoke insert, update, delete on public.expenses from anon, authenticated;
grant update (deleted_at) on public.expenses to authenticated;

-- ---------------------------------------------------------------------
-- 4. Reminders: skip shares already paid through Settle up, and allow
--    one reminder per expense per hour.
-- ---------------------------------------------------------------------
alter table public.expenses add column if not exists last_reminded_at timestamptz;

-- Same rule as applySettlements() in src/lib/settle.ts
create or replace function public.share_covered(p_expense uuid, p_member uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_trip uuid;
  v_settled numeric;
  v_net numeric;
  r record;
begin
  select trip_id into v_trip from public.expenses where id = p_expense;

  if not exists (select 1 from public.settlements where trip_id = v_trip and deleted_at is null) then
    return false;
  end if;
  select coalesce(sum(amount), 0) into v_settled from public.settlements
   where trip_id = v_trip and from_member = p_member and deleted_at is null;

  select coalesce(sum(x.delta), 0) into v_net from (
    select e.amount * e.fx_rate as delta from public.expenses e
     where e.trip_id = v_trip and e.deleted_at is null and e.paid_by = p_member
    union all
    select -s.amount * e.fx_rate from public.expense_splits s
      join public.expenses e on e.id = s.expense_id
     where e.trip_id = v_trip and e.deleted_at is null and s.member_id = p_member
    union all
    select s.amount * e.fx_rate from public.expense_splits s
      join public.expenses e on e.id = s.expense_id
     where e.trip_id = v_trip and e.deleted_at is null and s.member_id = p_member
       and s.status = 'paid' and s.member_id <> e.paid_by
    union all
    select -s.amount * e.fx_rate from public.expense_splits s
      join public.expenses e on e.id = s.expense_id
     where e.trip_id = v_trip and e.deleted_at is null and e.paid_by = p_member
       and s.status = 'paid' and s.member_id <> e.paid_by
    union all
    select amount from public.settlements
     where trip_id = v_trip and deleted_at is null and from_member = p_member
    union all
    select -amount from public.settlements
     where trip_id = v_trip and deleted_at is null and to_member = p_member
  ) x;

  -- exactly even, or in a settle-up and owing nothing → every open share is covered
  if abs(v_net) <= 0.009 or (v_net > 0 and exists (
       select 1 from public.settlements where trip_id = v_trip and deleted_at is null
          and p_member in (from_member, to_member))) then
    return exists (
      select 1 from public.expense_splits s join public.expenses e on e.id = s.expense_id
       where s.expense_id = p_expense and s.member_id = p_member
         and s.member_id <> e.paid_by and s.status <> 'paid');
  end if;
  if v_settled <= 0 then return false; end if;

  -- otherwise settle-ups pay off the oldest open shares first
  for r in
    select s.expense_id, s.amount * e.fx_rate as share from public.expense_splits s
      join public.expenses e on e.id = s.expense_id
     where e.trip_id = v_trip and e.deleted_at is null and s.member_id = p_member
       and s.member_id <> e.paid_by and s.status <> 'paid'
     order by e.spent_at, e.id::text
  loop
    if v_settled + 0.009 >= r.share then
      if r.expense_id = p_expense then return true; end if;
      v_settled := v_settled - r.share;
    end if;
  end loop;
  return false;
end $$;
revoke all on function public.share_covered(uuid, uuid) from public, anon, authenticated;

create or replace function public.remind_unpaid(p_expense uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  e public.expenses; payer_name text; n int := 0; r record;
begin
  select * into e from public.expenses where id = p_expense and deleted_at is null for update;
  if not found or not public.is_trip_member(e.trip_id) then raise exception 'not allowed'; end if;
  if e.last_reminded_at > now() - interval '1 hour' then return 0; end if;
  select display_name into payer_name from public.trip_members where id = e.paid_by;
  for r in select member_id, amount from public.expense_splits
           where expense_id = p_expense and status = 'unpaid' and member_id <> e.paid_by loop
    continue when public.share_covered(p_expense, r.member_id);
    perform public.push_to_members(e.trip_id, array[r.member_id],
      'Friendly reminder 🔔',
      'You owe ' || payer_name || ' ' || public.fmt_money(r.amount, e.currency) || ' for ' || e.title,
      jsonb_build_object('type', 'reminder', 'expenseId', e.id));
    n := n + 1;
  end loop;
  if n > 0 then
    update public.expenses set last_reminded_at = now() where id = p_expense;
  end if;
  return n;
end $$;
revoke all on function public.remind_unpaid(uuid) from public, anon;
grant execute on function public.remind_unpaid(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Account deletion also removes name, payment handles and photo
--    (matches the privacy policy: shared expenses stay under a neutral name).
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  update public.trip_members
     set user_id = null, display_name = 'Former member', phone = null, avatar_url = null, payment_methods = '[]'::jsonb
   where user_id = uid;
  delete from public.push_tokens where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------
-- 6. Receipt-scan limits that survive function restarts. The total cap
--    bounds the AI bill even if someone creates many guest accounts.
-- ---------------------------------------------------------------------
create table if not exists public.scan_usage (
  user_id uuid not null,
  day     date not null,
  n       int  not null default 0,
  primary key (user_id, day)
);
alter table public.scan_usage enable row level security;
revoke all on public.scan_usage from anon, authenticated;

create or replace function public.consume_scan() returns boolean
language plpgsql security definer set search_path = public as $$
declare
  per_user constant int := 20;
  everyone constant int := 500;
  today date := (now() at time zone 'utc')::date;
  used int;
begin
  if auth.uid() is null then return false; end if;
  if (select coalesce(sum(n), 0) from public.scan_usage where day = today) >= everyone then
    return false;
  end if;
  insert into public.scan_usage as u (user_id, day, n) values (auth.uid(), today, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where u.n < per_user
  returning u.n into used;
  return used is not null;
end $$;
revoke all on function public.consume_scan() from public, anon;
grant execute on function public.consume_scan() to authenticated;
