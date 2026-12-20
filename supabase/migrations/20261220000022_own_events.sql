-- An organizer manages the events they created or were added to, and sees the
-- people of those events. Admins manage everything. Volunteers still see every
-- published event.

create table public.event_organizers (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index on public.event_organizers (user_id);
-- People imported into an event. They may not be on any shift yet.
create table public.event_volunteers (
  event_id uuid not null references public.events(id) on delete cascade,
  volunteer_id uuid not null references sealed.volunteers(id) on delete cascade,
  primary key (event_id, volunteer_id)
);
create index on public.event_volunteers (volunteer_id);
create index if not exists events_owner on public.events (owner_user_id);
-- Read and changed through the functions below only.
alter table public.event_organizers enable row level security;
alter table public.event_volunteers enable row level security;
revoke all on public.event_organizers, public.event_volunteers from public, anon, authenticated;

-- Earlier imports wrote the event's name on each person.
insert into public.event_volunteers(event_id, volunteer_id)
select e.id, v.id from sealed.volunteers v join public.events e on v.purpose = 'event: ' || e.name
on conflict do nothing;


-- =========================================================================
-- WHO MANAGES WHAT
-- =========================================================================
create function public.manages_event(event uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role() = 'admin' or (app_role_is_at_least('organizer') and (
    exists (select 1 from public.events e where e.id = manages_event.event and e.owner_user_id = auth.uid())
    or exists (select 1 from public.event_organizers o where o.event_id = manages_event.event and o.user_id = auth.uid())))
$$;

create function public.manages_shift(shift uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.manages_event((select s.event_id from public.shifts s where s.id = shift))
$$;

/* On a shift, asking to join (unless declined) or imported. The coordinator of
   a shift is left out: anyone can be set as one, which must not open their data. */
create function public.event_people(evs uuid[]) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select a.volunteer_id from public.assignments a join public.shifts s on s.id = a.shift_id where s.event_id = any(evs)
  union select j.volunteer_id from public.join_requests j join public.shifts s on s.id = j.shift_id
         where s.event_id = any(evs) and j.status <> 'declined'
  union select i.volunteer_id from public.event_volunteers i where i.event_id = any(evs)
$$;

-- Everyone the signed-in organizer may see.
create function public.my_people() returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select v.id from sealed.volunteers v where app_role() = 'admin'
  union all
  select p from public.event_people(array(
    select e.id from public.events e where e.owner_user_id = auth.uid()
    union select o.event_id from public.event_organizers o where o.user_id = auth.uid())) p
   where app_role() = 'organizer'
$$;

/* Who can be put on an event's shifts. A coordinator picks from the people of
   that event only: the organizers' other events are not theirs to see. */
create function public.event_pool(event uuid) returns setof uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if public.manages_event(event) then return query select public.my_people(); return; end if;
  return query select public.event_people(array[event]);
end $$;

create function public.may_add(shift uuid, volunteer uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select volunteer in (select public.event_pool((select s.event_id from public.shifts s where s.id = shift)))
$$;

-- The people who hear about an event: those who run it, and the admins.
create function public.event_staff(event uuid, with_admins boolean default true) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select v.id from auth.users u join sealed.volunteers v on v.auth_user_id = u.id and v.deleted_at is null
   where (with_admins and u.raw_app_meta_data ->> 'role' = 'admin')
      or (u.raw_app_meta_data ->> 'role' in ('organizer', 'admin') and (
          u.id = (select e.owner_user_id from public.events e where e.id = event_staff.event)
          or u.id in (select o.user_id from public.event_organizers o where o.event_id = event_staff.event)))
$$;

revoke execute on function public.event_people(uuid[]), public.event_pool(uuid), public.event_staff(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.manages_event(uuid), public.manages_shift(uuid), public.my_people(), public.may_add(uuid, uuid) from public, anon;
grant execute on function public.manages_event(uuid), public.manages_shift(uuid), public.my_people(), public.may_add(uuid, uuid) to authenticated;


-- =========================================================================
-- ROWS
-- =========================================================================
drop policy events_read on public.events;
drop policy events_write_organizer on public.events;
-- The owner is checked on the row itself too: a new event isn't in the table yet when it is returned.
create policy events_read on public.events for select using (
  auth.uid() is not null and (published_at is not null or public.manages_event(id) or i_coordinate_event(id)
                              or (owner_user_id = auth.uid() and app_role_is_at_least('organizer'))));
create policy events_insert on public.events for insert
  with check (app_role_is_at_least('organizer') and owner_user_id = auth.uid());
create policy events_update on public.events for update using (public.manages_event(id)) with check (public.manages_event(id));
create policy events_delete on public.events for delete using (public.manages_event(id));
-- Nobody hands an event over or takes one. A new column needs its own grant here.
revoke update on public.events from anon, authenticated;
grant update (name, description, starts_at, ends_at, street, landmark, address, image, photos, min_age,
              map_x, map_y, lat, lng, published_at) on public.events to authenticated;

drop policy shifts_organizer_write on public.shifts;
drop policy shifts_read on public.shifts;
create policy shifts_organizer_write on public.shifts for all
  using (public.manages_event(event_id))
  with check (public.manages_event(event_id)
              and (coordinator_id is null or coordinator_id in (select c.id from public.staff_volunteers() c)));
-- It let a coordinator move a shift into any event. The app never used it.
drop policy shifts_coordinator_update on public.shifts;
create policy shifts_read on public.shifts for select using (
  auth.uid() is not null and (exists (select 1 from public.events e where e.id = shifts.event_id and e.published_at is not null)
                              or i_coordinate(id) or i_coordinate_event(event_id)));

drop policy assign_organizer_all on public.assignments;
drop policy assign_coord_access on public.assignments;
create policy assign_organizer_all on public.assignments for all
  using (public.manages_shift(shift_id)) with check (public.manages_shift(shift_id) and public.may_add(shift_id, volunteer_id));
create policy assign_coord_access on public.assignments for all
  using (i_coordinate(shift_id)) with check (i_coordinate(shift_id) and public.may_add(shift_id, volunteer_id));

-- It holds old and new rows of every event.
drop policy audit_admin_read on public.audit_log;
create policy audit_admin_read on public.audit_log for select using (app_role() = 'admin');

drop policy vol_organizer_all on sealed.volunteers;
create policy vol_organizer_read on sealed.volunteers for select using (id in (select public.my_people()));
-- The only thing organizers change on a person. Row access alone would let them
-- set the account or email too.
create function public.set_volunteer_availability(volunteer uuid, slots jsonb) returns uuid
language sql security definer set search_path = public, pg_temp as $$
  update public.volunteers v set availability = slots
   where v.id = volunteer and app_role_is_at_least('organizer') and v.id in (select public.my_people()) returning v.id
$$;
revoke execute on function public.set_volunteer_availability(uuid, jsonb) from public, anon;
grant execute on function public.set_volunteer_availability(uuid, jsonb) to authenticated;
create policy vol_admin_all on sealed.volunteers for all using (app_role() = 'admin') with check (app_role() = 'admin');

drop policy notif_organizer_all on sealed.notifications;
-- It accepted any recipient. The app sends through announce() and the others.
drop policy notif_coordinator_write on sealed.notifications;
create policy notif_organizer_all on sealed.notifications for all
  using (app_role() = 'admin' or (shift_id is not null and public.manages_shift(shift_id)))
  with check (app_role() = 'admin' or (shift_id is not null and public.manages_shift(shift_id) and public.may_add(shift_id, volunteer_id)));


-- =========================================================================
-- VIEWS
-- =========================================================================
create or replace view public.volunteers_coordinator with (security_barrier = true) as
 select id, app_pii_decrypt(first_name_enc) as first_name, app_pii_decrypt(last_name_enc) as last_name,
        app_pii_decrypt(phone_e164_enc) as phone_e164,
        coalesce(app_pii_decrypt(availability_enc)::jsonb, '[]'::jsonb) as availability
   from sealed.volunteers v
  where deleted_at is null and (id in (select public.my_people()) or on_my_team(id));

-- Published shifts of other organizers are readable, but they don't belong in these two.
create or replace view public.shift_coverage with (security_invoker = true) as
 select s.id as shift_id, s.event, s.room, s.task, s.starts_at, s.ends_at, s.min_headcount, s.max_headcount,
        n.taken as assigned_count, greatest(0::bigint, s.min_headcount - n.taken) as missing_count,
        case when n.taken < s.min_headcount then 'uncovered'
             when s.max_headcount is not null and n.taken >= s.max_headcount then 'full'
             else 'open' end as coverage_status
   from public.shifts s
  cross join lateral (select count(*) as taken from public.assignments a where a.shift_id = s.id and a.split_with is null) n
  where public.can_manage_shift(s.id);

create or replace view public.hours_by_event with (security_invoker = true) as
 select s.event, coalesce(sum(a.minutes_worked), 0::bigint)::numeric / 60.0 as hours,
        count(distinct a.volunteer_id) filter (where a.status in ('present', 'late')) as volunteers,
        count(distinct a.shift_id) as shifts
   from public.shifts s left join public.assignments a on a.shift_id = s.id
  where public.can_manage_shift(s.id)
  group by s.event;


-- =========================================================================
-- THE APP'S CALLS
-- =========================================================================
create or replace function public.app_schedule() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null then '[]'::jsonb else
    coalesce(jsonb_agg(to_jsonb(e) - 'owner_user_id'
                       || jsonb_build_object('mine', public.manages_event(e.id), 'shifts', public.app_shifts(e.id))
                       order by e.starts_at), '[]'::jsonb) end
  from public.events e where public.event_visible(e.id)
$$;

-- Other organizers' drafts are hidden, but their names are still taken.
create function public.event_name_taken(wanted text, except_event uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role_is_at_least('organizer')
     and exists (select 1 from public.events e where e.name = wanted and e.id is distinct from except_event)
$$;

create function public.coordinator_list() returns table (id uuid, first_name text, last_name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select v.id, v.first_name, v.last_name from public.staff_volunteers() s join public.volunteers v on v.id = s.id
   where s.role = 'coordinator' and app_role_is_at_least('organizer') order by 2, 3
$$;

-- For an import: which of these addresses already have a record.
create function public.known_emails(mails text[]) returns table (email text, dedupe_key text)
language sql stable security definer set search_path = public, pg_temp as $$
  with known as materialized (
    select lower(app_pii_decrypt(v.email_enc)) as mail, v.dedupe_key as key from public.volunteers v
     where app_role_is_at_least('organizer') and v.email_enc is not null and v.deleted_at is null
       and (v.dedupe_key not like 'auth:%' or public.email_was_proven(v.auth_user_id)))
  select k.mail, k.key from known k where k.mail = any(mails)
$$;

create function public.list_event_organizers(event uuid) returns table (id uuid, name text, email text, owner boolean, me boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.manages_event(event) then raise exception 'event not found'; end if;
  return query
  select u.id, coalesce(nullif(concat_ws(' ', v.first_name, v.last_name), ''), u.email::text), u.email::text, t.is_owner, u.id = auth.uid()
    from (select e.owner_user_id as uid, true as is_owner, null::timestamptz as at from public.events e where e.id = event
          union all select o.user_id, false, o.added_at from public.event_organizers o where o.event_id = event) t
    join auth.users u on u.id = t.uid
    left join public.volunteers v on v.auth_user_id = u.id and v.deleted_at is null
   order by t.is_owner desc, t.at;
end $$;

create function public.add_event_organizer(event uuid, mail text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare who uuid; person public.volunteers%rowtype; title text;
begin
  if not public.manages_event(event) then raise exception 'event not found'; end if;
  select u.id into who from auth.users u where lower(u.email) = lower(trim(mail)) and u.raw_app_meta_data ->> 'role' = 'organizer';
  if who is null then raise exception 'no organizer has this email'; end if;
  if exists (select 1 from public.events e where e.id = event and e.owner_user_id = who)
     or exists (select 1 from public.event_organizers o where o.event_id = event and o.user_id = who) then
    raise exception 'this organizer is already on the event';
  end if;
  insert into public.event_organizers(event_id, user_id) values (event, who);
  select * into person from public.volunteers where auth_user_id = who and deleted_at is null;
  select e.name into title from public.events e where e.id = event;
  if person.id is not null then
    insert into public.notifications(volunteer_id, kind, title, created_by)
    values (person.id, 'event', 'You now help run an event: ' || title, auth.uid());
  end if;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'add_organizer', 'events', event, jsonb_build_object('user', who));
  return coalesce(nullif(concat_ws(' ', person.first_name, person.last_name), ''), trim(mail));
end $$;

create function public.remove_event_organizer(event uuid, who uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.manages_event(event) then raise exception 'event not found'; end if;
  if exists (select 1 from public.events e where e.id = event and e.owner_user_id = who) then
    raise exception 'the creator can’t be removed';
  end if;
  delete from public.event_organizers o where o.event_id = event and o.user_id = who;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'remove_organizer', 'events', event, jsonb_build_object('user', who));
end $$;

revoke execute on function public.event_name_taken(text, uuid), public.coordinator_list(), public.known_emails(text[]),
  public.list_event_organizers(uuid), public.add_event_organizer(uuid, text), public.remove_event_organizer(uuid, uuid) from public, anon;
grant execute on function public.event_name_taken(text, uuid), public.coordinator_list(), public.known_emails(text[]),
  public.list_event_organizers(uuid), public.add_event_organizer(uuid, text), public.remove_event_organizer(uuid, uuid) to authenticated;


-- =========================================================================
-- THE SAME FUNCTIONS AS BEFORE, WITH THE NEW CHECKS
-- =========================================================================
create or replace function public.can_manage_shift(shift uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select public.manages_shift(shift) or public.i_coordinate(shift)
$function$;

create or replace function public.event_visible(event uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select public.manages_event(event_visible.event)
      or exists (select 1 from public.events e where e.id = event_visible.event and e.published_at is not null)
      or exists (select 1 from public.shifts s where s.event_id = event_visible.event and (
           s.coordinator_id = public.my_volunteer_id()
           or exists (select 1 from public.assignments a
                       where a.shift_id = s.id and a.volunteer_id = public.my_volunteer_id())
           or exists (select 1 from public.notifications n
                       where n.shift_id = s.id and n.kind = 'invite' and n.volunteer_id = public.my_volunteer_id())))
$function$;

create or replace function public.announce(title text, body text DEFAULT NULL::text, event_name text DEFAULT NULL::text, shift uuid DEFAULT NULL::uuid, send_at timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare n int;
begin
  if shift is null and event_name is null then raise exception 'announce: give event_name or shift'; end if;
  if not (app_role_is_at_least('organizer') or (shift is not null and public.can_manage_shift(shift)))
     or (shift is not null and not public.can_manage_shift(shift)) then
    raise exception 'not allowed';
  end if;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at, created_by)
  select distinct a.volunteer_id, 'announcement', announce.title, announce.body, announce.shift,
         announce.send_at, auth.uid()
    from public.assignments a join public.shifts s on s.id = a.shift_id
   where case when announce.shift is not null then s.id = announce.shift else s.event = event_name and public.manages_event(s.event_id) end;
  get diagnostics n = row_count;
  return n;
end $function$;

create or replace function public.assign_volunteers(event_name text)
 RETURNS TABLE(shift_id uuid, volunteer_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
       and public.manages_event(event_id)
       and starts_at > now()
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
       where vv.deleted_at is null and vv.consent_given_at is not null
         and vv.id in (select public.event_pool(s.event_id))
         and not exists (select 1 from public.staff_volunteers() sv where sv.id = vv.id);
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
                vv.created_at asc, vv.id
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
end $function$;

create or replace function public.coordinator_mark_absent(target_volunteer uuid, shift uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s_row public.shifts%rowtype;
begin
  select * into s_row from public.shifts where id = shift;
  if not found then raise exception 'shift not found'; end if;

  if not public.can_manage_shift(shift) then raise exception 'you do not run this shift'; end if;

  update public.assignments
     set status = 'absent'
   where shift_id = shift and volunteer_id = target_volunteer;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'mark_absent', 'assignments', target_volunteer,
          jsonb_build_object('shift_id', shift));
end $function$;

create or replace function public.mark_attendance(volunteer uuid, shift uuid, new_status assignment_status)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s_row public.shifts%rowtype;
begin
  select * into s_row from public.shifts where id = shift;
  if not found then raise exception 'shift not found'; end if;

  if not public.can_manage_shift(shift) then raise exception 'you do not run this shift'; end if;

  if not public.may_add(shift, volunteer) then raise exception 'volunteer not found'; end if;
  insert into public.assignments(shift_id, volunteer_id, status)
    values (shift, volunteer, new_status)
  on conflict (shift_id, volunteer_id)
    do update set
      status = new_status,
      checked_in_at = case
        when new_status in ('present', 'late') then coalesce(public.assignments.checked_in_at, now())
        else public.assignments.checked_in_at
      end;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'mark_attendance', 'assignments', volunteer,
          jsonb_build_object('shift_id', shift, 'status', new_status));
end $function$;

create or replace function public.offline_checkin_reconcile(records jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  rec jsonb;
  vid uuid;
  shift uuid;
  scanned_at timestamptz;
  dir text;
  s_row public.shifts%rowtype;
  new_status public.assignment_status;
  ok int := 0;
  errors jsonb := '[]'::jsonb;
begin
  if not app_role_is_at_least('coordinator') then
    raise exception 'coordinator or higher only';
  end if;

  for rec in select * from jsonb_array_elements(records) loop
    begin
      vid := app_qr_verify(rec ->> 'token');
      shift := (rec ->> 'shift_id')::uuid;
      scanned_at := (rec ->> 'scanned_at')::timestamptz;
      dir := coalesce(rec ->> 'direction', 'in');
      if vid is null then
        errors := errors || jsonb_build_object('record', rec, 'error', 'invalid_token');
        continue;
      end if;
      select * into s_row from public.shifts where id = shift;
      if not found then
        errors := errors || jsonb_build_object('record', rec, 'error', 'shift_not_found');
        continue;
      end if;
      if not public.can_manage_shift(shift) then
        errors := errors || jsonb_build_object('record', rec, 'error', 'not_your_shift');
        continue;
      end if;

      if dir = 'in' then
        new_status := case
          when s_row.starts_at is not null
               and scanned_at > coalesce((select a.covers_from from public.assignments a where a.shift_id = shift and a.volunteer_id = vid), s_row.starts_at) + (app_late_threshold() || ' minutes')::interval
          then 'late'::public.assignment_status
          else 'present'::public.assignment_status
        end;
        insert into public.assignments(shift_id, volunteer_id, status, checked_in_at)
          values (shift, vid, new_status, scanned_at)
        on conflict (shift_id, volunteer_id) do update set
          status = excluded.status,
          checked_in_at = coalesce(public.assignments.checked_in_at, excluded.checked_in_at);
      else
        update public.assignments
           set checked_out_at = coalesce(checked_out_at, scanned_at)
         where shift_id = shift and volunteer_id = vid;
      end if;
      ok := ok + 1;
    exception when others then
      errors := errors || jsonb_build_object('record', rec, 'error', sqlerrm);
    end;
  end loop;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'offline_reconcile', 'assignments', null,
          jsonb_build_object('ok', ok, 'errors', jsonb_array_length(errors)));

  return jsonb_build_object('ok', ok, 'errors', errors);
end $function$;

create or replace function public.delete_event(event uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare e public.events%rowtype;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  select * into e from public.events where id = event;
  if e.id is null or not public.manages_event(e.id) then raise exception 'event not found'; end if;
  perform public.delete_shifts(array(select s.id from public.shifts s where s.event_id = e.id), e.name);
  delete from public.events where id = e.id;
end $function$;

create or replace function public.delete_shift(shift uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s public.shifts%rowtype;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  select * into s from public.shifts where id = shift;
  if s.id is null or not public.manages_event(s.event_id) then raise exception 'shift not found'; end if;
  perform public.delete_shifts(array[shift], concat_ws(', ', s.task, s.event));
end $function$;

create or replace function public.delete_shifts(ids uuid[], what text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  if exists (select 1 from public.shifts s where s.id = any(ids) and not public.manages_event(s.event_id)) then raise exception 'shift not found'; end if;
  if exists (select 1 from public.assignments where shift_id = any(ids) and checked_in_at is not null) then
    raise exception 'people already checked in, deleting this would erase their hours';
  end if;
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  select distinct p.id, 'cancelled', 'Cancelled: ' || what, 'You no longer have a shift there.', auth.uid()
    from (select a.volunteer_id as id from public.assignments a join public.shifts s on s.id = a.shift_id
           where s.id = any(ids) and s.ends_at > now()
          union select s.coordinator_id from public.shifts s where s.id = any(ids) and s.ends_at > now()) p
   where p.id is not null;
  delete from public.shifts where id = any(ids);
end $function$;

create or replace function public.erase_volunteer(target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if app_role() <> 'admin' then  -- the person may be on other organizers' events too
    raise exception 'admin only';
  end if;
  delete from public.volunteers where id = target;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'erase_hard', 'volunteers', target,
          jsonb_build_object('purpose', 'art.17 hard erasure'));
end $function$;

create or replace function public.import_matches()
 RETURNS TABLE(imported uuid, imported_name text, account uuid, account_name text, email text, signed_up timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  return query
  with im as materialized (select v.id, v.first_name, v.last_name, lower(app_pii_decrypt(v.email_enc)) as mail
                             from public.volunteers v
                            where v.auth_user_id is null and v.id in (select public.my_people()) and v.deleted_at is null and v.email_enc is not null)
  select im.id, concat_ws(' ', im.first_name, im.last_name), a.id, concat_ws(' ', a.first_name, a.last_name), im.mail, a.created_at
    from im join auth.users u on lower(u.email) = im.mail
    join public.volunteers a on a.auth_user_id = u.id and a.deleted_at is null
   where a.dedupe_key like 'auth:%'
   order by 2;
end $function$;

create or replace function public.known_emails()
 RETURNS TABLE(email text, dedupe_key text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select lower(app_pii_decrypt(v.email_enc)), v.dedupe_key from public.volunteers v
   where app_role_is_at_least('organizer') and v.id in (select public.my_people()) and v.email_enc is not null and v.deleted_at is null
     and (v.dedupe_key not like 'auth:%' or public.email_was_proven(v.auth_user_id))
$function$;

create or replace function public.organizer_attendance_export(event_name text DEFAULT NULL::text)
 RETURNS TABLE(event text, shift_id uuid, task text, room text, starts_at timestamp with time zone, ends_at timestamp with time zone, volunteer_id uuid, first_name text, last_name text, phone text, email text, status assignment_status, checked_in_at timestamp with time zone, checked_out_at timestamp with time zone, minutes_worked integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app_role_is_at_least('organizer') then
    raise exception 'organizer only';
  end if;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'export', 'assignments', null,
          jsonb_build_object('event', event_name));

  return query
  select
    s.event, s.id, s.task, s.room, s.starts_at, s.ends_at,
    v.id, v.first_name, v.last_name,
    app_pii_decrypt(v.phone_e164_enc),
    app_pii_decrypt(v.email_enc),
    a.status, a.checked_in_at, a.checked_out_at, a.minutes_worked
  from public.assignments a
  join public.shifts s on s.id = a.shift_id
  join public.volunteers v on v.id = a.volunteer_id
  where v.deleted_at is null
    and public.manages_event(s.event_id)
    and (event_name is null or s.event = event_name)
  order by s.event, s.starts_at, v.last_name, v.first_name;
end $function$;

create or replace function public.queue_account_invites(keys text[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare n int;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  -- Decrypted once per person, not once per person and account.
  with im as materialized (
    select v.id, lower(app_pii_decrypt(v.email_enc)) as mail from public.volunteers v
     where v.dedupe_key in (select app_blind(k) from unnest(keys) k) and v.auth_user_id is null and v.deleted_at is null and v.email_enc is not null
       and v.id in (select public.my_people()))
  insert into public.account_invites as i (volunteer_id)
  select im.id from im where not exists (select 1 from auth.users u where lower(u.email) = im.mail)
  -- importing again retries letters that were given up on
  on conflict (volunteer_id) do update set queued_at = now(), tries = 0, taken_at = null
     where i.sent_at is null and (i.tries >= 3 or i.queued_at < now() - interval '7 days');
  get diagnostics n = row_count;
  return n;
end $function$;

create or replace function public.register_for_shift(shift uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare me public.volunteers%rowtype; s public.shifts%rowtype; ok boolean; was text;
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  if me.id is null then raise exception 'no volunteer record'; end if;
  select * into s from public.shifts where id = shift;
  if not found or not public.event_visible(s.event_id) then raise exception 'shift not found'; end if;
  if s.ends_at < now() then raise exception 'this shift is over'; end if;
  if exists (select 1 from public.assignments where shift_id = shift and volunteer_id = me.id) then return 'joined'; end if;
  ok := public.old_enough(me.id, s.event_id);
  if ok is null then raise exception 'this event has an age limit, add your age to your profile first'; end if;
  if not ok then raise exception 'you are too young for this event'; end if;
  if public.overlapping_shift(me.id, shift) then
    raise exception 'you already have a shift at that time';
  end if;

  if public.manages_event(s.event_id) or public.on_event(me.id, s.event_id)
     or exists (select 1 from public.notifications n where n.shift_id = shift and n.kind = 'invite' and n.volunteer_id = me.id) then
    insert into public.assignments(shift_id, volunteer_id) values (shift, me.id);
    delete from public.join_requests where shift_id = shift and volunteer_id = me.id;
    return 'joined';
  end if;

  if public.spots_taken(shift) >= s.max_headcount then
    raise exception 'this shift is full (%/%)', public.spots_taken(shift), s.max_headcount;
  end if;
  select status into was from public.join_requests where shift_id = shift and volunteer_id = me.id;
  if was = 'pending' then return 'requested'; end if;
  if was = 'declined' then raise exception 'the organizer declined your request for this shift'; end if;
  insert into public.join_requests(shift_id, volunteer_id) values (shift, me.id)
  on conflict (shift_id, volunteer_id) do update set status = 'pending', created_at = now(), reviewed_at = null, reviewed_by = null;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  select o, 'join', public.short_name(me.first_name, me.last_name) || ' wants to join', concat_ws(', ', s.task, s.event), shift, auth.uid()
    from public.event_staff(s.event_id) o
   where not exists (select 1 from public.notifications n  -- taking it back and asking again is no news
                      where n.volunteer_id = o and n.shift_id = shift and n.kind = 'join' and n.created_by = auth.uid()
                        and n.created_at > now() - interval '1 day');
  return 'requested';
end $function$;

create or replace function public.review_join(request uuid, approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare j public.join_requests%rowtype; s public.shifts%rowtype;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  select * into j from public.join_requests where id = request for update;
  if j.id is null or not public.manages_shift(j.shift_id) or j.status <> 'pending' then raise exception 'this request is already closed'; end if;
  select * into s from public.shifts where id = j.shift_id;
  if approve and not exists (select 1 from public.assignments where shift_id = s.id and volunteer_id = j.volunteer_id) then
    if s.ends_at < now() then raise exception 'this shift is over'; end if;
    if public.old_enough(j.volunteer_id, s.event_id) is not true then raise exception 'volunteer is too young for this event'; end if;
    if public.overlapping_shift(j.volunteer_id, s.id) then raise exception 'volunteer already has a shift at that time'; end if;
    insert into public.assignments(shift_id, volunteer_id) values (s.id, j.volunteer_id);
  end if;
  update public.join_requests set status = case when approve then 'approved' else 'declined' end,
         reviewed_at = now(), reviewed_by = auth.uid() where id = request;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  values (j.volunteer_id, 'joined', case when approve then 'You’re in: ' else 'Your request was declined: ' end || s.event,
          coalesce(s.task, s.room), s.id, auth.uid());
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), case when approve then 'approve_join' else 'decline_join' end, 'join_requests', j.volunteer_id,
          jsonb_build_object('shift_id', s.id));
end $function$;

create or replace function public.waiting_joins()
 RETURNS TABLE(id uuid, shift_id uuid, name text, email text, age integer, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  return query
  select j.id, j.shift_id, concat_ws(' ', v.first_name, v.last_name), app_pii_decrypt(v.email_enc), app_pii_decrypt(v.age_enc)::int, j.created_at
    from public.join_requests j join public.volunteers v on v.id = j.volunteer_id and v.deleted_at is null
    join public.shifts s on s.id = j.shift_id
   where j.status = 'pending' and public.manages_event(s.event_id) and (s.ends_at is null or s.ends_at > now())
   order by j.created_at;
end $function$;

create or replace function public.volunteer_qr_token(target_volunteer uuid, ttl_sec integer DEFAULT 120)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not (
    (app_role_is_at_least('organizer') and target_volunteer in (select public.my_people()))
    or (
      app_role_is_at_least('coordinator')
      and exists (
        select 1
          from public.assignments a
          join public.shifts s on s.id = a.shift_id
         where a.volunteer_id = target_volunteer
           and s.coordinator_id = (
             select v.id from public.volunteers v where v.auth_user_id = auth.uid()
           )
      )
    )
  ) then
    raise exception 'not allowed to issue QR for %', target_volunteer;
  end if;
  return app_qr_issue(target_volunteer, ttl_sec);
end $function$;

create or replace function public.assign_to_shift(shift uuid, volunteer uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s public.shifts%rowtype;
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  if not public.may_add(shift, volunteer) then raise exception 'volunteer not found'; end if;
  if public.overlapping_shift(volunteer, shift) then
    raise exception 'volunteer already has a shift at that time';
  end if;
  select * into s from public.shifts where id = shift;
  if public.old_enough(volunteer, s.event_id) = false then raise exception 'volunteer is too young for this event'; end if;
  insert into public.assignments(shift_id, volunteer_id) values (shift, volunteer);
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  values (volunteer, 'assigned', 'You were assigned: ' || s.event,
          coalesce(s.task || ' at ' || s.room, s.task, s.room), shift, auth.uid());
end $function$;

create or replace function public.shift_candidates(shift uuid)
 RETURNS TABLE(id uuid, first_name text, last_name text, availability jsonb, fit text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s public.shifts%rowtype;
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  select * into s from public.shifts where shifts.id = shift;
  return query
  with people as materialized (
    select v.id, v.first_name, v.last_name, v.availability
      from public.volunteers v
     where v.deleted_at is null and v.consent_given_at is not null
       and v.id in (select public.event_pool(s.event_id))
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
end $function$;

create or replace function public.invite_to_shift(shift uuid, volunteers uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare s public.shifts%rowtype; n int;
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  select * into s from public.shifts where id = shift;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  select v.id, 'invite', 'Can you help? ' || s.event,
         coalesce(s.task || ' at ' || s.room, s.task, s.room), shift, auth.uid()
    from public.volunteers v
   where v.id = any(volunteers) and v.deleted_at is null
     and v.id in (select public.event_pool(s.event_id))
     and not exists (select 1 from public.notifications n
                      where n.volunteer_id = v.id and n.shift_id = shift and n.kind = 'invite');
  get diagnostics n = row_count;
  return n;
end $function$;

create or replace function public.queue_shift_reminders()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare n int;
begin
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at)
  select p.volunteer_id, 'reminder', 'Shift tomorrow: ' || s.event,
         coalesce(s.task || ' at ' || s.room, s.task, s.room), s.id, s.starts_at - interval '24 hours'
    from public.shifts s
    join lateral (select a.volunteer_id from public.assignments a where a.shift_id = s.id and a.status = 'planned'
                  union select s.coordinator_id where s.coordinator_id is not null) p on true
   where s.starts_at > now() and s.starts_at - interval '24 hours' > now() - interval '10 minutes'
     and not exists (select 1 from public.notifications x
                      where x.volunteer_id = p.volunteer_id and x.shift_id = s.id and x.kind = 'reminder');
  get diagnostics n = row_count;

  insert into public.notifications(volunteer_id, kind, title, body, shift_id)
  select o, 'understaffed', 'Not enough people: ' || s.event,
         concat_ws(' · ', coalesce(s.task, s.room), public.spots_taken(s.id) || '/' || s.min_headcount), s.id
    from public.shifts s join public.events e on e.id = s.event_id and e.published_at is not null,
         public.event_staff(s.event_id, false) o
   where s.starts_at between now() and now() + interval '48 hours' and public.spots_taken(s.id) < s.min_headcount
     and not exists (select 1 from public.notifications x
                      where x.volunteer_id = o and x.shift_id = s.id and x.kind = 'understaffed');
  return n;
end $function$;

create or replace function public.link_import(imported uuid, account uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare who uuid;
begin
  if not exists (select 1 from public.import_matches() m where m.imported = link_import.imported and m.account = link_import.account) then
    raise exception 'these two records don''t match any more';
  end if;
  select auth_user_id into who from public.volunteers where id = account for update;
  if who is null then raise exception 'these two records don''t match any more'; end if;
  -- The imported record stays; everything the account did moves onto it.
  -- On the same shift twice: attendance wins, otherwise the account's row.
  delete from public.assignments a where a.volunteer_id = account and a.checked_in_at is null
     and exists (select 1 from public.assignments b where b.shift_id = a.shift_id and b.volunteer_id = imported and b.checked_in_at is not null);
  delete from public.assignments a where a.volunteer_id = imported
     and exists (select 1 from public.assignments b where b.shift_id = a.shift_id and b.volunteer_id = account);
  update public.assignments set volunteer_id = imported where volunteer_id = account;
  update public.assignments set split_with = imported where split_with = account;
  update public.shift_splits set requester = imported where requester = account;
  update public.shift_splits set partner = imported where partner = account;
  update public.shift_swaps set requester = imported where requester = account;
  update public.shift_swaps set partner = imported where partner = account;
  update public.friendships set requester = imported where requester = account;
  update public.friendships set recipient = imported where recipient = account;
  update public.friend_links set volunteer_id = imported where volunteer_id = account;
  delete from public.join_requests a where a.volunteer_id = imported
     and exists (select 1 from public.join_requests b where b.shift_id = a.shift_id and b.volunteer_id = account);
  update public.join_requests set volunteer_id = imported where volunteer_id = account;
  update public.push_subscriptions set volunteer_id = imported where volunteer_id = account;
  update public.notifications set volunteer_id = imported where volunteer_id = account;
  update public.messages set sender_id = imported where sender_id = account;
  update public.messages set recipient_id = imported where recipient_id = account;
  update public.shifts set coordinator_id = imported where coordinator_id = account;
  update public.volunteers v set lang = a.lang, notify_off = a.notify_off, share_events = a.share_events,
         phone_e164_enc = coalesce(v.phone_e164_enc, a.phone_e164_enc), age_enc = coalesce(v.age_enc, a.age_enc),
         availability = case when v.availability = '[]'::jsonb then a.availability else v.availability end
    from public.volunteers a where v.id = imported and a.id = account;
  update sealed.volunteers v set friend_events = greatest(v.friend_events, a.friend_events)
    from sealed.volunteers a where v.id = imported and a.id = account;
  insert into public.event_volunteers select ev.event_id, imported from public.event_volunteers ev where ev.volunteer_id = account on conflict do nothing;
  delete from public.volunteers where id = account;
  update public.volunteers set auth_user_id = who where id = imported;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'link_import', 'volunteers', imported, jsonb_build_object('account', who));
end $function$;
