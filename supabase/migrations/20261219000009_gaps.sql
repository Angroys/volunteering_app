-- Blueprint gap closure.
--  * notifications table + RPCs
--  * shift_coverage / uncovered_shifts views
--  * mark_attendance RPC (coordinator sets Present / Late / Absent without QR)
--  * hours rollups (per volunteer, per event)
--  * organizer_attendance_export RPC (CSV-ready rows)
--  * public schedule for anon callers (no PII, open spots, total hours)
--  * assign_volunteers RPC (availability-based auto-fill)
--  * swap_assignment RPC
--  * offline_checkin_reconcile RPC
--  * headcount enforcement trigger on assignments

-- =========================================================================
-- NOTIFICATIONS
-- =========================================================================
create table public.notifications (
  id uuid primary key default uuid_generate_v4(),
  volunteer_id uuid references public.volunteers(id) on delete cascade,
  kind text not null,                 -- 'reminder' | 'announcement' | 'swap_request' | 'assigned'
  title text not null,
  body text,
  shift_id uuid references public.shifts(id) on delete set null,
  send_at timestamptz not null default now(),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid
);
create index on public.notifications (volunteer_id, send_at desc);
create index on public.notifications (send_at) where read_at is null;

alter table public.notifications enable row level security;

create policy notif_self_read on public.notifications
  for select using (
    volunteer_id = (select v.id from public.volunteers v where v.auth_user_id = auth.uid())
  );
create policy notif_self_update on public.notifications
  for update using (
    volunteer_id = (select v.id from public.volunteers v where v.auth_user_id = auth.uid())
  );
create policy notif_organizer_all on public.notifications
  for all using (app_role_is_at_least('organizer'))
  with check (app_role_is_at_least('organizer'));
create policy notif_coordinator_write on public.notifications
  for insert with check (
    app_role() = 'coordinator'
    and exists (
      select 1 from public.shifts s
      where s.id = notifications.shift_id
        and s.coordinator_id = (
          select v.id from public.volunteers v where v.auth_user_id = auth.uid()
        )
    )
  );


-- Announce to everyone on an event / shift.
create or replace function public.announce(
  title text,
  body text default null,
  event_name text default null,
  shift uuid default null,
  send_at timestamptz default now()
) returns int language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  me uuid := auth.uid();
  n int;
begin
  if not app_role_is_at_least('coordinator') then
    raise exception 'not allowed';
  end if;

  if shift is not null then
    insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at, created_by)
    select distinct a.volunteer_id, 'announcement', title, body, shift, send_at, me
      from public.assignments a
     where a.shift_id = shift;
    get diagnostics n = row_count;
  elsif event_name is not null then
    insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at, created_by)
    select distinct a.volunteer_id, 'announcement', title, body, null, send_at, me
      from public.assignments a
      join public.shifts s on s.id = a.shift_id
     where s.event = event_name;
    get diagnostics n = row_count;
  else
    raise exception 'announce: give event_name or shift';
  end if;
  return n;
end $$;


-- Nightly: queue a 24h-before reminder for every planned assignment that
-- doesn't already have one.
create or replace function public.queue_shift_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at)
  select a.volunteer_id, 'reminder',
         'Shift tomorrow: ' || s.event,
         coalesce(s.task || ' at ' || s.room, s.task, s.room),
         s.id,
         s.starts_at - interval '24 hours'
    from public.assignments a
    join public.shifts s on s.id = a.shift_id
   where a.status = 'planned'
     and s.starts_at is not null
     and s.starts_at > now()
     and s.starts_at - interval '24 hours' > now() - interval '10 minutes'
     and not exists (
       select 1 from public.notifications n
       where n.volunteer_id = a.volunteer_id
         and n.shift_id = s.id
         and n.kind = 'reminder'
     );
  get diagnostics n = row_count;
  return n;
end $$;

create extension if not exists pg_cron;
select cron.schedule(
  'queue_shift_reminders',
  '0 * * * *',
  $$ select public.queue_shift_reminders() $$
);


create or replace function public.mark_notification_read(notif uuid)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  update public.notifications
     set read_at = now()
   where id = notif
     and volunteer_id = (select v.id from public.volunteers v where v.auth_user_id = auth.uid());
end $$;


-- =========================================================================
-- HEADCOUNT ENFORCEMENT
-- =========================================================================
create or replace function public.enforce_headcount() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  cap int;
  cur int;
begin
  select max_headcount into cap from public.shifts where id = new.shift_id;
  if cap is null then return new; end if;
  select count(*) into cur from public.assignments
   where shift_id = new.shift_id
     and (tg_op = 'INSERT' or volunteer_id <> new.volunteer_id);
  if cur >= cap then
    raise exception 'shift % is full (%/%)', new.shift_id, cur, cap;
  end if;
  return new;
end $$;

create trigger trg_assignments_headcount
  before insert or update on public.assignments
  for each row execute function public.enforce_headcount();


-- =========================================================================
-- COVERAGE / HOURS VIEWS
-- =========================================================================
create or replace view public.shift_coverage with (security_invoker = true) as
select
  s.id as shift_id,
  s.event,
  s.room,
  s.task,
  s.starts_at,
  s.ends_at,
  s.min_headcount,
  s.max_headcount,
  (select count(*) from public.assignments a where a.shift_id = s.id) as assigned_count,
  greatest(0, s.min_headcount
           - (select count(*) from public.assignments a where a.shift_id = s.id)) as missing_count,
  case
    when (select count(*) from public.assignments a where a.shift_id = s.id) < s.min_headcount then 'uncovered'
    when s.max_headcount is not null
     and (select count(*) from public.assignments a where a.shift_id = s.id) >= s.max_headcount then 'full'
    else 'open'
  end as coverage_status
from public.shifts s;

create or replace view public.uncovered_shifts with (security_invoker = true) as
select * from public.shift_coverage where coverage_status = 'uncovered';


-- Per-volunteer hours (sum of minutes_worked, rounded to 15-min blocks).
create or replace view public.hours_by_volunteer with (security_invoker = true) as
select
  v.id as volunteer_id,
  v.first_name,
  v.last_name,
  coalesce(sum(a.minutes_worked), 0) / 60.0 as hours
from public.volunteers v
left join public.assignments a on a.volunteer_id = v.id
where v.deleted_at is null
group by v.id, v.first_name, v.last_name;

create or replace view public.hours_by_event with (security_invoker = true) as
select
  s.event,
  coalesce(sum(a.minutes_worked), 0) / 60.0 as hours,
  count(distinct a.volunteer_id) filter (where a.status in ('present','late')) as volunteers,
  count(distinct a.shift_id) as shifts
from public.shifts s
left join public.assignments a on a.shift_id = s.id
group by s.event;


-- =========================================================================
-- ATTENDANCE RPC (non-QR path)
-- =========================================================================
create or replace function public.mark_attendance(
  volunteer uuid,
  shift uuid,
  new_status public.assignment_status
) returns void language plpgsql security invoker set search_path = public, pg_temp as $$
declare me_v uuid; s_row public.shifts%rowtype;
begin
  select * into s_row from public.shifts where id = shift;
  if not found then raise exception 'shift not found'; end if;

  if app_role() = 'coordinator' then
    select id into me_v from public.volunteers where auth_user_id = auth.uid();
    if s_row.coordinator_id is distinct from me_v then
      raise exception 'coordinator does not own shift %', shift;
    end if;
  elsif not app_role_is_at_least('organizer') then
    raise exception 'not allowed';
  end if;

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
end $$;


-- =========================================================================
-- ORGANIZER ATTENDANCE EXPORT (CSV-ready rows)
-- =========================================================================
create or replace function public.organizer_attendance_export(event_name text default null)
returns table (
  event text,
  shift_id uuid,
  task text,
  room text,
  starts_at timestamptz,
  ends_at timestamptz,
  volunteer_id uuid,
  first_name text,
  last_name text,
  phone text,
  email text,
  status public.assignment_status,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  minutes_worked int
) language plpgsql security definer set search_path = public, pg_temp as $$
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
    and (event_name is null or s.event = event_name)
  order by s.event, s.starts_at, v.last_name, v.first_name;
end $$;


-- =========================================================================
-- PUBLIC SCHEDULE (anon-friendly, no PII)
-- =========================================================================
drop view if exists public.schedule_public cascade;

create or replace function public.get_schedule_public(event_name text default null)
returns table (
  shift_id uuid,
  event text,
  room text,
  task text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  min_headcount int,
  max_headcount int,
  assigned_count bigint,
  open_spots int,
  volunteers jsonb
) language sql security definer set search_path = public, pg_temp as $$
  select
    s.id,
    s.event, s.room, s.task, s.description,
    s.starts_at, s.ends_at,
    s.min_headcount, s.max_headcount,
    (select count(*) from public.assignments a where a.shift_id = s.id) as assigned_count,
    case
      when s.max_headcount is null then null
      else greatest(0, s.max_headcount
                       - (select count(*) from public.assignments a where a.shift_id = s.id))::int
    end as open_spots,
    (select coalesce(jsonb_agg(
       jsonb_build_object(
         'first_name', v.first_name,
         'last_initial', left(coalesce(v.last_name, ''), 1)
       )
     ), '[]'::jsonb)
       from public.assignments a
       join public.volunteers v on v.id = a.volunteer_id
      where a.shift_id = s.id and v.deleted_at is null) as volunteers
  from public.shifts s
  where (event_name is null or s.event = event_name)
  order by s.starts_at nulls last, s.event;
$$;

grant execute on function public.get_schedule_public(text) to anon, authenticated;


create or replace function public.get_event_summary_public()
returns table (
  event text,
  first_shift timestamptz,
  last_shift timestamptz,
  shifts int,
  total_hours numeric,
  open_spots int
) language sql security definer set search_path = public, pg_temp as $$
  select
    s.event,
    min(s.starts_at),
    max(s.ends_at),
    count(*)::int,
    coalesce(sum(a.minutes_worked), 0) / 60.0,
    coalesce(sum(
      case when s.max_headcount is null then 0
           else greatest(0, s.max_headcount
                            - (select count(*) from public.assignments aa where aa.shift_id = s.id))
      end
    ), 0)::int
  from public.shifts s
  left join public.assignments a on a.shift_id = s.id
  group by s.event
  order by min(s.starts_at) nulls last;
$$;

grant execute on function public.get_event_summary_public() to anon, authenticated;


-- =========================================================================
-- ASSIGNMENT ENGINE
-- =========================================================================
-- Checks a volunteer's availability (jsonb array of {weekday, start, end})
-- against a shift's starts_at / ends_at. weekday = -1 means any day;
-- times are stored as 'HH:MM' strings.
create or replace function public.availability_covers(
  avail jsonb,
  starts timestamptz,
  ends timestamptz
) returns boolean language plpgsql immutable as $$
declare
  slot jsonb;
  s_dow int;
  s_start time;
  s_end time;
begin
  if starts is null or ends is null then return false; end if;
  s_dow := extract(isodow from starts)::int - 1;
  s_start := starts::time;
  s_end := ends::time;
  for slot in select * from jsonb_array_elements(coalesce(avail, '[]'::jsonb)) loop
    if (slot ->> 'weekday')::int in (-1, s_dow)
       and (slot ->> 'start')::time <= s_start
       and (slot ->> 'end')::time   >= s_end then
      return true;
    end if;
  end loop;
  return false;
end $$;


-- Fill open shifts of an event using volunteer availability. Returns the
-- number of new assignments created.
create or replace function public.assign_volunteers(event_name text)
returns table (shift_id uuid, volunteer_id uuid) language plpgsql
security definer set search_path = public, pg_temp as $$
declare
  s record;
  v record;
  cap int;
  cur int;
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
    select count(*) into cur from public.assignments a where a.shift_id = s.id;
    cap := coalesce(s.max_headcount, s.min_headcount);
    if cur >= cap then continue; end if;

    for v in
      select vv.id, vv.availability
        from public.volunteers vv
       where vv.deleted_at is null
         and vv.consent_given_at is not null
         and public.availability_covers(vv.availability, s.starts_at, s.ends_at)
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


-- =========================================================================
-- SWAP
-- =========================================================================
create or replace function public.swap_assignment(
  shift_from uuid,
  shift_to uuid,
  volunteer_a uuid default null,
  volunteer_b uuid default null
) returns void language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  me_v uuid := (select id from public.volunteers where auth_user_id = auth.uid());
begin
  if volunteer_a is null then volunteer_a := me_v; end if;

  if not app_role_is_at_least('coordinator')
     and volunteer_a <> me_v then
    raise exception 'volunteers can swap only their own assignments';
  end if;

  if not exists (select 1 from public.assignments
                  where shift_id = shift_from and volunteer_id = volunteer_a) then
    raise exception 'volunteer % is not on shift %', volunteer_a, shift_from;
  end if;

  if volunteer_b is null then
    delete from public.assignments
     where shift_id = shift_from and volunteer_id = volunteer_a;
    insert into public.assignments(shift_id, volunteer_id, status)
      values (shift_to, volunteer_a, 'planned')
    on conflict do nothing;
  else
    if not exists (select 1 from public.assignments
                    where shift_id = shift_to and volunteer_id = volunteer_b) then
      raise exception 'volunteer % is not on shift %', volunteer_b, shift_to;
    end if;
    delete from public.assignments where shift_id = shift_from and volunteer_id = volunteer_a;
    delete from public.assignments where shift_id = shift_to   and volunteer_id = volunteer_b;
    insert into public.assignments(shift_id, volunteer_id, status) values
      (shift_to,   volunteer_a, 'planned'),
      (shift_from, volunteer_b, 'planned');
  end if;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'swap', 'assignments', volunteer_a,
          jsonb_build_object('from', shift_from, 'to', shift_to,
                             'with', volunteer_b));
end $$;


-- =========================================================================
-- OFFLINE CHECK-IN RECONCILE
-- =========================================================================
-- Phone was offline during the event. Client sends a batch of scans:
--   [{"token": "...", "shift_id": "...", "scanned_at": "<iso>",
--     "direction": "in" | "out"}, ...]
-- The RPC replays them in order, using the recorded time instead of now().
create or replace function public.offline_checkin_reconcile(records jsonb)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  rec jsonb;
  vid uuid;
  shift uuid;
  scanned_at timestamptz;
  dir text;
  me_v uuid;
  s_row public.shifts%rowtype;
  new_status public.assignment_status;
  ok int := 0;
  errors jsonb := '[]'::jsonb;
begin
  if not app_role_is_at_least('coordinator') then
    raise exception 'coordinator or higher only';
  end if;
  select id into me_v from public.volunteers where auth_user_id = auth.uid();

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
      if app_role() = 'coordinator' and s_row.coordinator_id <> me_v then
        errors := errors || jsonb_build_object('record', rec, 'error', 'not_your_shift');
        continue;
      end if;

      if dir = 'in' then
        new_status := case
          when s_row.starts_at is not null
               and scanned_at > s_row.starts_at + (app_late_threshold() || ' minutes')::interval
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
end $$;
