-- Finish a trip: owner marks it done, every member gets a "final balances ready" push.
alter table public.trips add column if not exists finished_at timestamptz;

create or replace function public.finish_trip(p_trip uuid, p_finished boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  t_name text;
  ids uuid[];
begin
  if not exists (
    select 1 from public.trip_members
     where trip_id = p_trip and user_id = auth.uid() and role = 'owner' and left_at is null
  ) then
    raise exception 'only the group owner can finish a trip';
  end if;

  update public.trips
     set finished_at = case when p_finished then coalesce(finished_at, now()) else null end
   where id = p_trip
  returning name into t_name;

  if p_finished then
    select array_agg(id) into ids from public.trip_members where trip_id = p_trip and left_at is null;
    perform public.push_to_members(
      p_trip, ids,
      coalesce(t_name, 'Your trip') || ' is finished',
      'Final balances are ready. Open Fairpay to settle up.',
      jsonb_build_object('type', 'trip_finished'));
  end if;
end $$;

revoke all on function public.finish_trip(uuid, boolean) from public, anon;
grant execute on function public.finish_trip(uuid, boolean) to authenticated;
