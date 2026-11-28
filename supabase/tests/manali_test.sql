-- Manali trip end-to-end test: Vikas, Virat, Karan (+ outsider Rahul)
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;

create or replace function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false); end $$;
create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAIL: %', msg; end if; raise notice 'PASS: %', msg; end $$;
set client_min_messages = notice;

-- users sign up (anonymous or Google — both create auth.users rows)
insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', '{"full_name":"Vikas"}'),
 ('00000000-0000-0000-0000-0000000000b2', '{"full_name":"Virat"}'),
 ('00000000-0000-0000-0000-0000000000c3', '{}'),
 ('00000000-0000-0000-0000-0000000000d4', '{"full_name":"Rahul"}');
select pg_temp.check((select count(*) = 4 from profiles), 'profiles auto-created for every signup');

-- push tokens
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
insert into push_tokens values ('ExponentPushToken[vikas]', auth.uid(), 'android');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
insert into push_tokens values ('ExponentPushToken[virat]', auth.uid(), 'android');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
insert into push_tokens values ('ExponentPushToken[karan]', auth.uid(), 'ios');
update profiles set display_name = 'Karan' where id = auth.uid();

-- 1. Vikas creates "Manali Trip" and adds Karan as a placeholder
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select (create_trip('11111111-1111-1111-1111-111111111111', 'Manali Trip', 'Travel', 'INR',
        'aaaaaaaa-0000-0000-0000-000000000001', 'Vikas', '[{"rail":"upi","handle":"vikas@okaxis"}]')).invite_code as code \gset
select pg_temp.check(:'code' ~ '^[A-Z0-9]{6}$', 'invite code generated: ' || :'code');
-- idempotent re-sync from offline queue
select create_trip('11111111-1111-1111-1111-111111111111', 'Manali Trip', 'Travel', 'INR',
        'aaaaaaaa-0000-0000-0000-000000000001', 'Vikas', '[]');
select pg_temp.check((select count(*) = 1 from trips), 'create_trip is idempotent');
insert into trip_members (id, trip_id, display_name)
values ('cccccccc-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'Karan');

-- 2. Outsider Rahul sees nothing
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d4');
select pg_temp.check((select count(*) = 0 from trips), 'outsider cannot see the trip');
select pg_temp.check((select count(*) = 0 from trip_members), 'outsider cannot see members');
do $$ begin
  begin
    insert into trip_members (trip_id, display_name) values ('11111111-1111-1111-1111-111111111111', 'Hacker');
    raise exception 'FAIL: outsider inserted a member';
  exception when insufficient_privilege then raise notice 'PASS: outsider cannot add members (RLS)';
  end;
end $$;

-- 3. Virat joins with the code as a new member
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((invite_preview(:'code')->>'name') = 'Manali Trip', 'invite preview shows group name');
select join_trip(:'code', null, 'Virat', '[{"rail":"phonepe","handle":"virat@ybl"}]');
select pg_temp.check((select count(*) = 3 from trip_members), 'Virat now sees all 3 members');
select pg_temp.check((select count(*) = 1 from net.calls where body::text like '%Virat joined%'),
                     'push: "Virat joined" sent');
select id as virat_member from trip_members where user_id = auth.uid() \gset

-- 4. Karan joins and claims the "Karan" placeholder Vikas created
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
select (invite_preview(:'code')->'members') as m \gset
select pg_temp.check(:'m'::jsonb @> '[{"display_name":"Karan","claimed":false}]', 'Karan sees unclaimed "Karan" slot');
select join_trip(:'code', 'cccccccc-0000-0000-0000-000000000003', null, null);
select pg_temp.check((select user_id = auth.uid() from trip_members where id = 'cccccccc-0000-0000-0000-000000000003'),
                     'Karan claimed his placeholder (no duplicate member)');
select pg_temp.check((select count(*) = 3 from trip_members), 'still exactly 3 members');

-- Virat cannot hijack Karan's member row
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
do $$ begin
  begin
    update trip_members set user_id = auth.uid() where id = 'cccccccc-0000-0000-0000-000000000003';
    raise exception 'FAIL: hijack worked';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS: cannot take over another member';
  end;
end $$;

-- 5. Vikas adds Hotel ₹6,000 split equally → push to Virat & Karan
truncate net.calls;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select upsert_expense(
  jsonb_build_object('id','e0000000-0000-0000-0000-000000000001','trip_id','11111111-1111-1111-1111-111111111111',
    'title','Hotel','amount',6000,'currency','INR','paid_by','aaaaaaaa-0000-0000-0000-000000000001','tag','Stay'),
  jsonb_build_array(
    jsonb_build_object('member_id','aaaaaaaa-0000-0000-0000-000000000001','amount',2000),
    jsonb_build_object('member_id',:'virat_member','amount',2000),
    jsonb_build_object('member_id','cccccccc-0000-0000-0000-000000000003','amount',2000)));
select pg_temp.check((select count(*) = 2 from net.calls), 'push sent to exactly 2 friends (not to Vikas himself)');
select pg_temp.check((select bool_and(body::text like '%Vikas paid ₹6,000.00 for Hotel. Your share: ₹2,000.00%') from net.calls),
                     'push text: "Vikas paid ₹6,000.00 for Hotel. Your share: ₹2,000.00"');
select pg_temp.check((select string_agg(body->0->>'to', ',' order by body->0->>'to') from net.calls)
                     = 'ExponentPushToken[karan],ExponentPushToken[virat]', 'pushes go to Virat and Karan devices');
select pg_temp.check((select status from expense_splits where member_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'paid',
                     'payer share auto-marked paid');

-- re-sync same expense (offline retry) → no duplicate push
truncate net.calls;
select upsert_expense(
  jsonb_build_object('id','e0000000-0000-0000-0000-000000000001','trip_id','11111111-1111-1111-1111-111111111111',
    'title','Hotel','amount',6000,'currency','INR','paid_by','aaaaaaaa-0000-0000-0000-000000000001'),
  jsonb_build_array(
    jsonb_build_object('member_id','aaaaaaaa-0000-0000-0000-000000000001','amount',2000),
    jsonb_build_object('member_id',:'virat_member','amount',2000),
    jsonb_build_object('member_id','cccccccc-0000-0000-0000-000000000003','amount',2000)));
select pg_temp.check((select count(*) = 0 from net.calls), 'retrying an expense does not re-notify');

-- bad split total is rejected
do $$ begin
  begin
    perform upsert_expense(
      jsonb_build_object('id',gen_random_uuid(),'trip_id','11111111-1111-1111-1111-111111111111',
        'title','Bad','amount',100,'currency','INR','paid_by','aaaaaaaa-0000-0000-0000-000000000001'),
      jsonb_build_array(jsonb_build_object('member_id','aaaaaaaa-0000-0000-0000-000000000001','amount',50)));
    raise exception 'FAIL: bad split accepted';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS: splits that do not add up are rejected';
  end;
end $$;

-- 6. Virat adds Fuel ₹1,500 (Virat paid)
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select upsert_expense(
  jsonb_build_object('id','e0000000-0000-0000-0000-000000000002','trip_id','11111111-1111-1111-1111-111111111111',
    'title','Fuel','amount',1500,'currency','INR','paid_by',:'virat_member'),
  jsonb_build_array(
    jsonb_build_object('member_id','aaaaaaaa-0000-0000-0000-000000000001','amount',500),
    jsonb_build_object('member_id',:'virat_member','amount',500),
    jsonb_build_object('member_id','cccccccc-0000-0000-0000-000000000003','amount',500)));

-- 7. Karan adds Dinner ₹900 in USD? No: Karan pays $30 dinner abroad-style at fx 84 → ₹2,520
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
select upsert_expense(
  jsonb_build_object('id','e0000000-0000-0000-0000-000000000003','trip_id','11111111-1111-1111-1111-111111111111',
    'title','Dinner','amount',30,'currency','USD','fx_rate',84,'paid_by','cccccccc-0000-0000-0000-000000000003'),
  jsonb_build_array(
    jsonb_build_object('member_id','aaaaaaaa-0000-0000-0000-000000000001','amount',10),
    jsonb_build_object('member_id',:'virat_member','amount',10),
    jsonb_build_object('member_id','cccccccc-0000-0000-0000-000000000003','amount',10)));

-- 8. Payment flow on Hotel: Virat says "I paid" → marked, Vikas gets push
truncate net.calls;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select pg_temp.check(set_split_status('e0000000-0000-0000-0000-000000000001', :'virat_member', 'paid') = 'marked',
                     'Virat "I paid" becomes "marked" (needs Vikas to confirm)');
select pg_temp.check((select body->0->>'to' from net.calls) = 'ExponentPushToken[vikas]'
                     and (select body::text like '%Virat says they paid you ₹2,000.00%' from net.calls),
                     'push to Vikas: "Virat says they paid you ₹2,000.00"');
-- Virat cannot touch Karan's share
do $$ begin
  begin
    perform set_split_status('e0000000-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'paid');
    raise exception 'FAIL: Virat changed Karan share';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS: Virat cannot mark Karan''s share';
  end;
end $$;

truncate net.calls;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.check(set_split_status('e0000000-0000-0000-0000-000000000001', :'virat_member', 'paid') = 'paid',
                     'Vikas confirms → paid');
select pg_temp.check((select body->0->>'to' from net.calls) = 'ExponentPushToken[virat]', 'push to Virat: confirmed');

-- 9. Reminder for Karan on Hotel
truncate net.calls;
select pg_temp.check(remind_unpaid('e0000000-0000-0000-0000-000000000001') = 1, 'reminder sent only to Karan (still unpaid)');

-- 10. Balances in INR (what the app computes)
--   Hotel 6000 by Vikas (Virat paid back 2000), Fuel 1500 by Virat, Dinner $30×84 by Karan
create temp view bal as
with ledger as (
  select e.paid_by as member_id, e.amount * e.fx_rate as delta from expenses e where e.deleted_at is null
  union all
  select s.member_id, -s.amount * e.fx_rate from expense_splits s join expenses e on e.id = s.expense_id
  union all -- a paid share settles that debt between debtor and payer
  select s.member_id, s.amount * e.fx_rate from expense_splits s join expenses e on e.id = s.expense_id
   where s.status = 'paid' and s.member_id <> e.paid_by
  union all
  select e.paid_by, -s.amount * e.fx_rate from expense_splits s join expenses e on e.id = s.expense_id
   where s.status = 'paid' and s.member_id <> e.paid_by
)
select m.display_name, round(sum(l.delta), 2) as net
from ledger l join trip_members m on m.id = l.member_id group by m.display_name;
select * from bal order by display_name;
select pg_temp.check((select net from bal where display_name = 'Vikas') = 660.00, 'Vikas is owed ₹660');
select pg_temp.check((select net from bal where display_name = 'Virat') = 160.00, 'Virat is owed ₹160');
select pg_temp.check((select net from bal where display_name = 'Karan') = -820.00, 'Karan owes ₹820');
select pg_temp.check((select sum(net) from bal) = 0, 'balances sum to zero');

-- 11. Karan deletes account → his member row stays (balances intact) but unlinked
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
reset role;
-- delete_my_account runs as definer; simulate call with Karan's identity
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
set role authenticated;
select delete_my_account();
reset role;
select pg_temp.check((select user_id is null from trip_members where id = 'cccccccc-0000-0000-0000-000000000003'),
                     'deleted account: member unlinked, history kept');
select pg_temp.check(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000c3'),
                     'auth user removed');
select pg_temp.check((select count(*) = 3 from expenses), 'expenses intact after account deletion');
-- 12. Hardening: a member cannot take over a friend's money details
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
set role authenticated;
do $$ begin
  begin
    update trip_members set payment_methods = '[{"rail":"upi","handle":"evil@upi"}]'
     where id = 'aaaaaaaa-0000-0000-0000-000000000001';
    raise exception 'FAIL: changed a friend''s pay method';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS: cannot change a friend''s pay method';
  end;
  begin
    update trip_members set role = 'owner' where user_id = auth.uid();
    raise exception 'FAIL: made self owner';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS: cannot change own role';
  end;
  begin
    update expense_splits set status = 'paid' where member_id <> auth.uid();
    raise exception 'FAIL: wrote a split directly';
  exception when insufficient_privilege then raise notice 'PASS: splits cannot be written directly';
  end;
end $$;
update expenses set deleted_at = now() where id = 'e0000000-0000-0000-0000-000000000002';
select pg_temp.check((select deleted_at is not null from expenses where id = 'e0000000-0000-0000-0000-000000000002'),
                     'members can still delete an expense');
reset role;

\echo ALL_TESTS_PASSED
