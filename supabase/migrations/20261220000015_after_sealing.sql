-- Fewer decrypts after sealing, drafts closed to direct reads, and friend
-- milestones that stay earned.

-- =========================================================================
-- EACH VALUE DECRYPTED ONCE
-- =========================================================================
create or replace function public.assign_volunteers(event_name text)
returns table (shift_id uuid, volunteer_id uuid) language plpgsql
security definer set search_path = public, pg_temp as $$
declare
  s record;
  v record;
  cap int;
  cur int;
  ids uuid[];
  slots jsonb[];
begin
  if not app_role_is_at_least('organizer') then
    raise exception 'organizer only';
  end if;

  for s in
    select *
      from public.shifts
     where event = event_name
       and starts_at is not null
       and ends_at is not null
     order by starts_at
  loop
    select count(*) into cur from public.assignments a where a.shift_id = s.id and a.split_with is null;
    cap := coalesce(s.max_headcount, s.min_headcount);
    if cur >= cap then continue; end if;

    -- Availability is encrypted: read it once, at the first shift with room.
    if ids is null then
      select coalesce(array_agg(vv.id), '{}'), coalesce(array_agg(vv.availability), '{}') into ids, slots
        from public.volunteers vv
       where vv.deleted_at is null and vv.consent_given_at is not null;
    end if;

    for v in
      select vv.id
        from unnest(ids, slots) p(id, availability)
        join public.volunteers vv on vv.id = p.id  -- plain columns only, nothing is decrypted here
       where vv.deleted_at is null
         and vv.consent_given_at is not null
         and public.availability_covers(p.availability, s.starts_at, s.ends_at)
         and public.old_enough(vv.id, s.event_id) is distinct from false
         and not exists (
           select 1 from public.assignments a
            where a.volunteer_id = vv.id
              and a.shift_id in (
                select ss.id from public.shifts ss
                 where ss.starts_at < s.ends_at and ss.ends_at > s.starts_at
              )
         )
       order by (select count(*) from public.assignments aa where aa.volunteer_id = vv.id) asc,
                vv.created_at asc
       limit (cap - cur)
    loop
      insert into public.assignments(shift_id, volunteer_id, status)
        values (s.id, v.id, 'planned')
      on conflict do nothing;

      shift_id := s.id;
      volunteer_id := v.id;
      return next;

      insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at)
      values (v.id, 'assigned',
              'You were assigned: ' || s.event,
              coalesce(s.task || ' at ' || s.room, s.task, s.room),
              s.id, now());
    end loop;
  end loop;
end $$;

create or replace function public.app_shifts(ev uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with people as materialized (
    select v.id, v.first_name, v.last_name, v.deleted_at from public.volunteers v
     where v.id in (select s.coordinator_id from public.shifts s where s.event_id = ev
                    union
                    select a.volunteer_id from public.assignments a join public.shifts s on s.id = a.shift_id
                     where s.event_id = ev))
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'room', s.room, 'task', s.task, 'description', s.description,
    'starts_at', s.starts_at, 'ends_at', s.ends_at,
    'taken', public.spots_taken(s.id), 'min', s.min_headcount, 'max', s.max_headcount, 'allow_split', s.allow_split,
    'coordinator_id', s.coordinator_id,
    'coordinator', (select trim(concat_ws(' ', c.first_name, c.last_name))
                      from people c where c.id = s.coordinator_id),
    'volunteers', (select coalesce(jsonb_agg(public.short_name(v.first_name, v.last_name)
                                             order by v.first_name), '[]'::jsonb)
                     from public.assignments a join people v on v.id = a.volunteer_id
                    where a.shift_id = s.id and v.deleted_at is null)
  ) order by s.starts_at nulls last, s.task), '[]'::jsonb)
  from public.shifts s where s.event_id = ev
$$;

create or replace function public.shift_candidates(shift uuid)
returns table (id uuid, first_name text, last_name text, availability jsonb, fit text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.shifts%rowtype;
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  select * into s from public.shifts where shifts.id = shift;
  return query
  with people as materialized (
    select v.id, v.first_name, v.last_name, v.availability
      from public.volunteers v
     where v.deleted_at is null and v.consent_given_at is not null
       and public.old_enough(v.id, s.event_id) is distinct from false
       and not exists (select 1 from public.assignments a where a.shift_id = shift and a.volunteer_id = v.id)
       and not exists (select 1 from public.staff_volunteers() sv where sv.id = v.id))
  select p.id, p.first_name, p.last_name, p.availability,
         case when public.overlapping_shift(p.id, shift) then 'overlap'
              when p.availability = '[]'::jsonb then 'unknown'
              when public.availability_covers(p.availability, s.starts_at, s.ends_at) then 'fits'
              else 'outside' end
    from people p
   order by 5, 2, 3;
end $$;


-- =========================================================================
-- DRAFTS IN DIRECT READS
-- =========================================================================
-- The app shows the schedule through app_schedule(), which still lets people
-- on a draft, or invited to it, see it. These policies decide what a direct
-- query returns.
-- Runs as the owner, so the policies on events and shifts don't call each other.
create function public.i_coordinate_event(event uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role_is_at_least('coordinator') and exists (
    select 1 from public.shifts s
     where s.event_id = i_coordinate_event.event and s.coordinator_id = public.my_volunteer_id())
$$;
revoke execute on function public.i_coordinate_event(uuid) from public, anon;
grant execute on function public.i_coordinate_event(uuid) to authenticated;

drop policy events_read_all on public.events;
create policy events_read on public.events for select to authenticated using (
  auth.uid() is not null and (
    published_at is not null
    or app_role_is_at_least('organizer')
    or public.i_coordinate_event(id)));

drop policy shifts_read_all on public.shifts;
create policy shifts_read on public.shifts for select to authenticated using (
  auth.uid() is not null and (
    exists (select 1 from public.events e where e.id = shifts.event_id and e.published_at is not null)
    or app_role_is_at_least('organizer')
    or public.i_coordinate(id)  -- also a shift without an event
    or public.i_coordinate_event(event_id)));


-- =========================================================================
-- FRIEND MILESTONES STAY EARNED
-- =========================================================================
-- Only a number is kept, not who the friend was.
alter table sealed.volunteers add column friend_events int not null default 0;

create function public.count_friend_events(volunteer uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(distinct s.event_id)::int
    from public.assignments a join public.shifts s on s.id = a.shift_id
   where a.volunteer_id = volunteer and a.checked_in_at is not null
     and exists (select 1 from public.assignments b join public.shifts o on o.id = b.shift_id
                  where o.event_id = s.event_id and b.checked_in_at is not null
                    and public.are_friends(a.volunteer_id, b.volunteer_id))
$$;
revoke execute on function public.count_friend_events(uuid) from public, anon, authenticated;

create or replace function public.events_with_friends() returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(public.count_friend_events(public.my_volunteer_id()),
                  (select v.friend_events from sealed.volunteers v where v.id = public.my_volunteer_id()))
$$;

-- Before a friendship goes, also when the other person deletes their account.
create function public.keep_friend_events() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update sealed.volunteers v set friend_events = c.n
    from (select p.id, public.count_friend_events(p.id) as n
            from unnest(array[old.requester, old.recipient]) p(id)) c
   where v.id = c.id and v.deleted_at is null and c.n > v.friend_events;
  return old;
end $$;
revoke execute on function public.keep_friend_events() from public, anon, authenticated;
create trigger friendships_keep_events before delete on public.friendships
  for each row when (old.status = 'accepted') execute function public.keep_friend_events();

-- Linking an account to an imported record deletes the account's own row.
do $$
declare
  def text := pg_get_functiondef('public.link_import(uuid, uuid)'::regprocedure);
  was text := 'delete from public.volunteers where id = account;';
begin
  if position(was in def) = 0 then raise exception 'link_import changed'; end if;
  execute replace(def, was,
    'update sealed.volunteers v set friend_events = greatest(v.friend_events, a.friend_events)
    from sealed.volunteers a where v.id = imported and a.id = account;
  ' || was);
end $$;

notify pgrst, 'reload schema';
