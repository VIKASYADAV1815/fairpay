-- =====================================================================
-- Settle-ups need the receiver's confirmation. Run AFTER
-- 20261128020000_hardening.sql. Safe to re-run.
--
--   debtor says "I paid"            → pending (not counted in balances)
--   receiver records / confirms it  → confirmed
--   receiver is not on the app      → anyone in the group, confirmed
-- =====================================================================

do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'settlements' and column_name = 'confirmed_at') then
    alter table public.settlements add column confirmed_at timestamptz;
    -- settle-ups recorded before this rule stay counted (only on the first run)
    update public.settlements set confirmed_at = created_at;
  end if;
end $$;

-- Clients may only insert a settle-up and later soft-delete it.
revoke update, delete on public.settlements from anon, authenticated;
grant update (deleted_at) on public.settlements to authenticated;

create or replace function public.guard_settlement_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  payer_user uuid;
  receiver_user uuid;
begin
  if auth.uid() is null then return new; end if;
  select user_id into payer_user from public.trip_members where id = new.from_member;
  select user_id into receiver_user from public.trip_members where id = new.to_member;

  if tg_op = 'INSERT' then
    if receiver_user is null or receiver_user = auth.uid() then
      new.confirmed_at := now();
    elsif payer_user = auth.uid() then
      new.confirmed_at := null;
    else
      raise exception 'only the person paying or being paid can record this payment';
    end if;
    new.created_by := auth.uid();
    new.deleted_at := null;
  elsif new.deleted_at is distinct from old.deleted_at then
    if receiver_user is not null and receiver_user <> auth.uid()
       and payer_user is distinct from auth.uid() then
      raise exception 'only the person paying or being paid can undo this payment';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_settlement_rules on public.settlements;
create trigger guard_settlement_rules before insert or update on public.settlements
  for each row execute function public.guard_settlement_rules();

create or replace function public.notify_settlement() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  payer_name text;
  receiver_name text;
  cur text;
begin
  select display_name into payer_name from public.trip_members where id = new.from_member;
  select display_name into receiver_name from public.trip_members where id = new.to_member;
  select currency into cur from public.trips where id = new.trip_id;
  if new.confirmed_at is null then
    perform public.push_to_members(new.trip_id, array[new.to_member],
      'Payment to confirm',
      payer_name || ' says they paid you ' || public.fmt_money(new.amount, cur) || '. Tap to confirm.',
      jsonb_build_object('type', 'settlement_marked', 'settlementId', new.id));
  else
    perform public.push_to_members(new.trip_id, array[new.from_member],
      'Payment recorded ✅',
      receiver_name || ' got your ' || public.fmt_money(new.amount, cur),
      jsonb_build_object('type', 'settlement_recorded', 'settlementId', new.id));
  end if;
  return new;
end $$;
drop trigger if exists notify_settlement on public.settlements;
create trigger notify_settlement after insert on public.settlements
  for each row when (auth.uid() is not null) execute function public.notify_settlement();

create or replace function public.confirm_settlement(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.settlements;
  receiver public.trip_members;
  cur text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into s from public.settlements where id = p_id and deleted_at is null for update;
  if not found then return; end if;  -- already cancelled
  if not public.is_trip_member(s.trip_id) then raise exception 'not allowed'; end if;
  select * into receiver from public.trip_members where id = s.to_member;
  if receiver.user_id is not null and receiver.user_id <> auth.uid() then
    raise exception 'only % can confirm this payment', receiver.display_name;
  end if;
  if s.confirmed_at is not null then return; end if;

  select currency into cur from public.trips where id = s.trip_id;
  if p_accept then
    update public.settlements set confirmed_at = now() where id = p_id;
  else
    update public.settlements set deleted_at = now() where id = p_id;
  end if;
  perform public.push_to_members(s.trip_id, array[s.from_member],
    case when p_accept then 'Payment confirmed ✅' else 'Payment not received' end,
    receiver.display_name || case when p_accept then ' confirmed your ' else ' has not received your ' end
      || public.fmt_money(s.amount, cur),
    jsonb_build_object('type', case when p_accept then 'settlement_confirmed' else 'settlement_rejected' end));
end $$;
revoke all on function public.confirm_settlement(uuid, boolean) from public, anon;
grant execute on function public.confirm_settlement(uuid, boolean) to authenticated;

-- Same rule as applySettlements() in src/lib/settle.ts: only confirmed
-- settle-ups count.
create or replace function public.share_covered(p_expense uuid, p_member uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_trip uuid;
  v_settled numeric;
  v_net numeric;
  r record;
begin
  select trip_id into v_trip from public.expenses where id = p_expense;

  if not exists (select 1 from public.settlements
                  where trip_id = v_trip and deleted_at is null and confirmed_at is not null) then
    return false;
  end if;
  select coalesce(sum(amount), 0) into v_settled from public.settlements
   where trip_id = v_trip and from_member = p_member and deleted_at is null and confirmed_at is not null;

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
     where trip_id = v_trip and deleted_at is null and confirmed_at is not null and from_member = p_member
    union all
    select -amount from public.settlements
     where trip_id = v_trip and deleted_at is null and confirmed_at is not null and to_member = p_member
  ) x;

  -- exactly even, or in a settle-up and owing nothing → every open share is covered
  if abs(v_net) <= 0.009 or (v_net > 0 and exists (
       select 1 from public.settlements
        where trip_id = v_trip and deleted_at is null and confirmed_at is not null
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

-- Don't nag someone whose payment is waiting for confirmation.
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
    continue when exists (select 1 from public.settlements
                           where trip_id = e.trip_id and from_member = r.member_id
                             and deleted_at is null and confirmed_at is null);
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
