-- Everything the Relay frontend needs from the database, plus the fixes that
-- had to land before the anon key ships in a browser bundle.
--
--  1. lock down SECURITY DEFINER helpers (they were callable by anon over RPC)
--  2. non-recursive RLS helpers, explicit table grants
--  3. event / shift / assignment columns the UI shows
--  4. account bootstrap: link a signed-in user to a volunteers row
--  5. access requests (coordinator / organizer)
--  6. messages between a coordinator and their team
--  7. shift sign-up, invites, help requests, single assignment
--  8. published schedule
--  9. fixes to existing RPCs

-- =========================================================================
-- 1. LOCK DOWN HELPERS
-- =========================================================================
-- Postgres grants EXECUTE to PUBLIC by default, so POST /rest/v1/rpc/app_pii_key
-- returned the PII master key to anyone holding the anon key.
revoke execute on function app_pii_key()               from public, anon, authenticated;
revoke execute on function app_pii_encrypt(text)       from public, anon, authenticated;
revoke execute on function app_qr_jwt_secret()         from public, anon, authenticated;
revoke execute on function app_qr_issue(uuid, int)     from public, anon, authenticated;
revoke execute on function app_qr_verify(text)         from public, anon;
grant  execute on function app_qr_verify(text)         to authenticated;
-- The security_invoker views decrypt as the caller, so signed-in users keep this.
revoke execute on function app_pii_decrypt(bytea)      from public, anon;
grant  execute on function app_pii_decrypt(bytea)      to authenticated;

revoke execute on function public.record_consent(text, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.gdpr_retention_sweep()                  from public, anon, authenticated;
revoke execute on function public.queue_shift_reminders()                 from public, anon, authenticated;

-- Issues a token for the caller only, so it can run as the owner.
alter function public.my_qr_token(int) security definer;


-- =========================================================================
-- 2. RLS HELPERS
-- =========================================================================
-- The old policies read volunteers from inside a volunteers policy, which
-- Postgres rejects as infinite recursion. These run as the owner instead.
create or replace function public.my_volunteer_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select id from public.volunteers where auth_user_id = auth.uid() and deleted_at is null
$$;

create or replace function public.i_coordinate(shift uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role_is_at_least('coordinator') and exists (
    select 1 from public.shifts s
     where s.id = shift and s.coordinator_id = public.my_volunteer_id()
  )
$$;

create or replace function public.can_manage_shift(shift uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role_is_at_least('organizer') or public.i_coordinate(shift)
$$;

create or replace function public.on_my_team(volunteer uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role_is_at_least('coordinator') and exists (
    select 1 from public.assignments a join public.shifts s on s.id = a.shift_id
     where a.volunteer_id = volunteer and s.coordinator_id = public.my_volunteer_id()
  )
$$;

-- A coordinator with a row policy on volunteers could read email and age of
-- anyone they put on their shift, through volunteers_organizer. They get this
-- view only: it runs as the owner, filters on the team, and has neither column.
drop policy if exists vol_coordinator_read on public.volunteers;
drop view public.volunteers_coordinator;
create view public.volunteers_coordinator with (security_barrier = true) as
select v.id, v.first_name, v.last_name, app_pii_decrypt(v.phone_e164_enc) as phone_e164, v.availability
  from public.volunteers v
 where v.deleted_at is null
   and (app_role_is_at_least('organizer') or public.on_my_team(v.id));
revoke all on public.volunteers_coordinator from public, anon, authenticated;

-- The API refuses an admin without a second factor. Direct PostgREST calls
-- skip the API, so the role itself has to depend on it.
create or replace function app_role() returns text
language sql stable as $$
  select case
    when c #>> '{app_metadata,role}' = 'admin' and coalesce(c ->> 'aal', '') <> 'aal2' then 'volunteer'
    else coalesce(nullif(c #>> '{app_metadata,role}', ''), 'volunteer') end
  from (select nullif(current_setting('request.jwt.claims', true), '')::jsonb as c) x
$$;

drop policy if exists shifts_coordinator_update on public.shifts;
create policy shifts_coordinator_update on public.shifts
  for update using (public.i_coordinate(id));

drop policy if exists assign_self_read on public.assignments;
create policy assign_self_read on public.assignments
  for select using (volunteer_id = public.my_volunteer_id());

drop policy if exists assign_coord_access on public.assignments;
create policy assign_coord_access on public.assignments
  for all using (public.i_coordinate(shift_id)) with check (public.i_coordinate(shift_id));

drop policy if exists notif_self_read on public.notifications;
create policy notif_self_read on public.notifications
  for select using (volunteer_id = public.my_volunteer_id());
drop policy if exists notif_self_update on public.notifications;
create policy notif_self_update on public.notifications
  for update using (volunteer_id = public.my_volunteer_id());
drop policy if exists notif_coordinator_write on public.notifications;
create policy notif_coordinator_write on public.notifications
  for insert with check (shift_id is not null and public.i_coordinate(shift_id));

-- A volunteer could update every column of their own row, including
-- auth_user_id, consent and retention. Nothing in the app needs that.
drop policy if exists vol_self_update on public.volunteers;


-- =========================================================================
-- 3. COLUMNS THE UI SHOWS
-- =========================================================================
alter table public.events
  add column city text not null default 'Chișinău',
  add column street text,
  add column landmark text,
  add column image text,
  add column min_age int check (min_age is null or min_age between 0 and 99),
  add column map_x real not null default 46 check (map_x between 0 and 100),
  add column map_y real not null default 52 check (map_y between 0 and 100),
  add column published_at timestamptz;

alter table public.shifts add column allow_split boolean not null default false;
alter table public.assignments add column confirmed_at timestamptz;

-- Imported shifts only carry a free-text event name. Give each its event row.
insert into public.events(slug, name, starts_at, ends_at)
select 'event-' || left(md5(s.event), 10), s.event,
       min(s.starts_at), greatest(max(coalesce(s.ends_at, s.starts_at)), min(s.starts_at) + interval '1 hour')
  from public.shifts s
 where s.event_id is null and s.starts_at is not null
   and not exists (select 1 from public.events e where e.name = s.event)
 group by s.event
on conflict (slug) do nothing;

update public.shifts s set event_id = e.id
  from public.events e
 where s.event_id is null and e.name = s.event;

-- Every schedule was public before this migration. Keep the existing ones so.
update public.events set published_at = now() where published_at is null;


-- =========================================================================
-- 4. ACCOUNTS
-- =========================================================================
create table public.access_requests (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('coordinator', 'organizer')),
  full_name text not null,
  email text not null,
  organization text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid
);
alter table public.access_requests enable row level security;
create policy access_self_read on public.access_requests
  for select using (user_id = auth.uid());
-- Organizers review coordinators. Only an admin sees and grants organizers.
create policy access_staff_read on public.access_requests
  for select using (
    app_role() = 'admin' or (app_role() = 'organizer' and role = 'coordinator')
  );


-- Called on every sign-in. Links the user to an imported record with the same
-- confirmed email, or creates a fresh one, and files the access request picked
-- at sign-up. user_metadata is user-editable, so it only ever produces a
-- *pending* request, never a role.
create or replace function public.ensure_my_account() returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u record;
  meta jsonb;
  vid uuid;
  full_name text;
  wanted text;
begin
  select id, email, email_confirmed_at, raw_user_meta_data into u
    from auth.users where id = auth.uid();
  if u.id is null then raise exception 'not signed in'; end if;
  if u.email_confirmed_at is null then raise exception 'email not confirmed'; end if;

  meta := coalesce(u.raw_user_meta_data, '{}'::jsonb);
  full_name := left(nullif(trim(meta ->> 'full_name'), ''), 120);

  perform pg_advisory_xact_lock(hashtext(u.id::text));
  select id into vid from public.volunteers where auth_user_id = u.id;

  if vid is null then
    select id into vid from public.volunteers
     where auth_user_id is null and deleted_at is null
       and lower(app_pii_decrypt(email_enc)) = lower(u.email)
     order by created_at limit 1;
    if vid is not null then
      update public.volunteers set auth_user_id = u.id where id = vid;
    else
      insert into public.volunteers(
        auth_user_id, dedupe_key, first_name, last_name, email_enc,
        consent_given_at, purpose, retention_until
      ) values (
        u.id, 'auth:' || u.id,
        coalesce(split_part(full_name, ' ', 1), 'Volunteer'),
        nullif(trim(substr(full_name, length(split_part(full_name, ' ', 1)) + 1)), ''),
        app_pii_encrypt(u.email),
        case when (meta ->> 'consent') = 'true' then now() end,
        'volunteer account', now() + interval '365 days'
      ) returning id into vid;
    end if;
  end if;

  wanted := meta ->> 'requested_role';
  if wanted in ('coordinator', 'organizer') and app_role() = 'volunteer' then
    insert into public.access_requests(user_id, role, full_name, email, organization)
    values (u.id, wanted, coalesce(full_name, u.email), u.email,
            left(nullif(trim(meta ->> 'organization'), ''), 160))
    on conflict (user_id) do nothing;
  end if;
  return vid;
end $$;


create or replace function public.review_access_request(request uuid, approve boolean)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.access_requests%rowtype;
begin
  select * into r from public.access_requests where id = request for update;
  if not (app_role() = 'admin' or (app_role() = 'organizer' and r.role = 'coordinator')) then
    raise exception 'not allowed to review this request';
  end if;
  if r.id is null then raise exception 'request not found'; end if;
  if r.status <> 'pending' then raise exception 'request already %', r.status; end if;

  update public.access_requests
     set status = case when approve then 'approved' else 'declined' end,
         reviewed_at = now(), reviewed_by = auth.uid()
   where id = request;

  if approve then
    update auth.users
       set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                               || jsonb_build_object('role', r.role)
     where id = r.user_id;
  end if;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), case when approve then 'grant_role' else 'decline_role' end,
          'auth.users', r.user_id, jsonb_build_object('role', r.role));
  return r.role;
end $$;


-- volunteers rows that belong to staff accounts; kept out of volunteer lists.
create or replace function public.staff_volunteers()
returns table (id uuid, role text) language sql stable security definer
set search_path = public, pg_temp as $$
  select v.id, u.raw_app_meta_data ->> 'role'
    from public.volunteers v join auth.users u on u.id = v.auth_user_id
   where app_role_is_at_least('coordinator')
     and v.deleted_at is null
     and u.raw_app_meta_data ->> 'role' in ('coordinator', 'organizer', 'admin')
$$;


-- =========================================================================
-- 5. SCHEDULE FOR SIGNED-IN USERS
-- =========================================================================
create or replace function public.short_name(first_name text, last_name text) returns text
language sql immutable as $$
  select trim(coalesce(first_name, '') ||
              case when coalesce(last_name, '') <> '' then ' ' || left(last_name, 1) || '.' else '' end)
$$;

create or replace function public.app_shifts(ev uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'room', s.room, 'task', s.task, 'description', s.description,
    'starts_at', s.starts_at, 'ends_at', s.ends_at,
    'min', s.min_headcount, 'max', s.max_headcount, 'allow_split', s.allow_split,
    'coordinator_id', s.coordinator_id,
    'coordinator', (select trim(concat_ws(' ', c.first_name, c.last_name))
                      from public.volunteers c where c.id = s.coordinator_id),
    'volunteers', (select coalesce(jsonb_agg(public.short_name(v.first_name, v.last_name)
                                             order by v.first_name), '[]'::jsonb)
                     from public.assignments a join public.volunteers v on v.id = a.volunteer_id
                    where a.shift_id = s.id and v.deleted_at is null)
  ) order by s.starts_at nulls last, s.task), '[]'::jsonb)
  from public.shifts s where s.event_id = ev
$$;
revoke execute on function public.app_shifts(uuid) from public, anon, authenticated;

create or replace function public.app_schedule() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null then '[]'::jsonb else
    coalesce(jsonb_agg(to_jsonb(e) - 'owner_user_id'
                       || jsonb_build_object('shifts', public.app_shifts(e.id))
                       order by e.starts_at), '[]'::jsonb) end
  from public.events e
$$;


-- =========================================================================
-- 6. MESSAGES
-- =========================================================================
create table public.messages (
  id uuid primary key default uuid_generate_v4(),
  sender_id uuid not null references public.volunteers(id) on delete cascade,
  recipient_id uuid not null references public.volunteers(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index on public.messages (recipient_id, created_at desc);
create index on public.messages (sender_id, created_at desc);
alter table public.messages enable row level security;

-- Only a coordinator and the people on their shifts can write to each other.
create or replace function public.can_message(other uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.assignments a join public.shifts s on s.id = a.shift_id
     where (a.volunteer_id = public.my_volunteer_id() and s.coordinator_id = other)
        or (a.volunteer_id = other and s.coordinator_id = public.my_volunteer_id())
  )
$$;
create policy messages_read on public.messages
  for select using (public.my_volunteer_id() in (sender_id, recipient_id));
create policy messages_send on public.messages
  for insert with check (sender_id = public.my_volunteer_id() and public.can_message(recipient_id));


-- =========================================================================
-- 7. SHIFT ACTIONS
-- =========================================================================
create or replace function public.overlapping_shift(volunteer uuid, shift uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.shifts t
      join public.shifts o on o.id <> t.id and o.starts_at < t.ends_at and o.ends_at > t.starts_at
      join public.assignments a on a.shift_id = o.id and a.volunteer_id = volunteer
     where t.id = shift)
$$;
revoke execute on function public.overlapping_shift(uuid, uuid) from public, anon, authenticated;

create or replace function public.register_for_shift(shift uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id(); s public.shifts%rowtype;
begin
  if me is null then raise exception 'no volunteer record'; end if;
  select * into s from public.shifts where id = shift;
  if not found then raise exception 'shift not found'; end if;
  if s.ends_at < now() then raise exception 'this shift is over'; end if;
  if exists (select 1 from public.assignments where shift_id = shift and volunteer_id = me) then return; end if;
  if public.overlapping_shift(me, shift) then
    raise exception 'you already have a shift at that time';
  end if;
  insert into public.assignments(shift_id, volunteer_id) values (shift, me);
end $$;

create or replace function public.confirm_my_shift(shift uuid, coming boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.assignments set confirmed_at = case when coming then now() end
   where shift_id = shift and volunteer_id = public.my_volunteer_id();
  if not found then raise exception 'you are not on this shift'; end if;
end $$;

create or replace function public.assign_to_shift(shift uuid, volunteer uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.shifts%rowtype;
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  if public.overlapping_shift(volunteer, shift) then
    raise exception 'volunteer already has a shift at that time';
  end if;
  select * into s from public.shifts where id = shift;
  insert into public.assignments(shift_id, volunteer_id) values (shift, volunteer);
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  values (volunteer, 'assigned', 'You were assigned: ' || s.event,
          coalesce(s.task || ' at ' || s.room, s.task, s.room), shift, auth.uid());
end $$;

create or replace function public.shift_candidates(shift uuid)
returns table (id uuid, first_name text, last_name text, availability jsonb, fit text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.shifts%rowtype;
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  select * into s from public.shifts where shifts.id = shift;
  return query
  select v.id, v.first_name, v.last_name, v.availability,
         case when public.overlapping_shift(v.id, shift) then 'overlap'
              when v.availability = '[]'::jsonb then 'unknown'
              when public.availability_covers(v.availability, s.starts_at, s.ends_at) then 'fits'
              else 'outside' end
    from public.volunteers v
   where v.deleted_at is null and v.consent_given_at is not null
     and not exists (select 1 from public.assignments a where a.shift_id = shift and a.volunteer_id = v.id)
     and not exists (select 1 from public.staff_volunteers() sv where sv.id = v.id)
   order by 5, 2, 3;
end $$;

create or replace function public.invite_to_shift(shift uuid, volunteers uuid[]) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.shifts%rowtype; n int;
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  select * into s from public.shifts where id = shift;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  select v.id, 'invite', 'Can you help? ' || s.event,
         coalesce(s.task || ' at ' || s.room, s.task, s.room), shift, auth.uid()
    from public.volunteers v
   where v.id = any(volunteers) and v.deleted_at is null
     and not exists (select 1 from public.notifications n
                      where n.volunteer_id = v.id and n.shift_id = shift and n.kind = 'invite');
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.shift_invites(shift uuid)
returns table (volunteer_id uuid, name text, status text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.can_manage_shift(shift) then raise exception 'not allowed'; end if;
  return query
  select v.id, public.short_name(v.first_name, v.last_name),
         case when a.checked_in_at is not null then 'checked_in'
              when a.volunteer_id is not null then 'accepted' else 'pending' end
    from public.notifications n
    join public.volunteers v on v.id = n.volunteer_id
    left join public.assignments a on a.shift_id = n.shift_id and a.volunteer_id = v.id
   where n.shift_id = shift and n.kind = 'invite' order by n.created_at;
end $$;

create or replace function public.request_help(shift uuid, topic text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.volunteers%rowtype; s public.shifts%rowtype;
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  select * into s from public.shifts where id = shift;
  if not exists (select 1 from public.assignments where shift_id = shift and volunteer_id = me.id) then
    raise exception 'you are not on this shift';
  end if;
  if s.coordinator_id is null then raise exception 'this shift has no coordinator yet'; end if;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  values (s.coordinator_id, 'help', left(topic, 120),
          public.short_name(me.first_name, me.last_name) || ' · ' || coalesce(s.task, s.event),
          shift, auth.uid());
end $$;


-- =========================================================================
-- 8. PUBLISHED SCHEDULE (anon)
-- =========================================================================
create or replace function public.get_event_public(event_slug text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'name', e.name, 'slug', e.slug, 'city', e.city,
    'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'total_minutes', (select coalesce(sum(a.minutes_worked), 0) from public.assignments a
                        join public.shifts s on s.id = a.shift_id where s.event_id = e.id),
    'shifts', (select coalesce(jsonb_agg(x - 'coordinator' - 'coordinator_id'), '[]'::jsonb)
                 from jsonb_array_elements(public.app_shifts(e.id)) x))
  from public.events e where e.slug = event_slug and e.published_at is not null
$$;
grant execute on function public.get_event_public(text) to anon, authenticated;

-- The two older public functions now respect "published" as well. The summary
-- also counted open spots once per assignment; each shift counts once now.
drop function if exists public.get_event_summary_public();
create function public.get_event_summary_public()
returns table (slug text, event text, first_shift timestamptz, last_shift timestamptz,
               shifts int, total_hours numeric, open_spots int, image text, place text)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.slug, e.name, min(s.starts_at), max(s.ends_at), count(*)::int,
         coalesce(sum(x.minutes), 0) / 60.0,
         coalesce(sum(greatest(0, s.max_headcount - x.assigned)), 0)::int,
         e.image, concat_ws(', ', e.landmark, e.city)
    from public.events e
    join public.shifts s on s.event_id = e.id
    cross join lateral (
      select count(*) as assigned, coalesce(sum(a.minutes_worked), 0) as minutes
        from public.assignments a where a.shift_id = s.id) x
   where e.published_at is not null
   group by e.id order by e.starts_at
$$;
grant execute on function public.get_event_summary_public() to anon, authenticated;

do $$
declare def text := pg_get_functiondef('public.get_schedule_public(text)'::regprocedure);
begin
  if position('where (event_name is null' in def) = 0 then raise exception 'get_schedule_public changed'; end if;
  execute replace(def, 'where (event_name is null',
    'where exists (select 1 from public.events e where e.id = s.event_id and e.published_at is not null) and (event_name is null');
end $$;


-- =========================================================================
-- 9. FIXES TO EXISTING RPCs
-- =========================================================================
-- Availability is written in local wall-clock time; the server runs in UTC.
-- A slot covers one day, so a shift that runs past midnight never fits.
create or replace function public.availability_covers(avail jsonb, starts timestamptz, ends timestamptz)
returns boolean language sql stable as $$
  select exists (
    select 1
      from (select starts at time zone 'Europe/Chisinau' as a,
                   -- ending at 00:00 counts as the end of the day before
                   (ends - interval '1 minute') at time zone 'Europe/Chisinau' as b) t,
           jsonb_array_elements(coalesce(avail, '[]'::jsonb)) slot
     where a::date = b::date
       and (slot ->> 'weekday')::int in (-1, extract(isodow from a)::int - 1)
       and (slot ->> 'start')::time <= a::time
       and (slot ->> 'end')::time - interval '1 minute' >= b::time)
$$;

-- Marking attendance on a full shift failed, because the upsert fires the
-- insert trigger and counted the volunteer against themselves. The row lock
-- stops two sign-ups from taking the last spot together.
create or replace function public.enforce_headcount() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare cap int; cur int;
begin
  if tg_op = 'UPDATE' and new.shift_id = old.shift_id then return new; end if;
  select max_headcount into cap from public.shifts where id = new.shift_id for update;
  if cap is null then return new; end if;
  select count(*) into cur from public.assignments
   where shift_id = new.shift_id and volunteer_id <> new.volunteer_id;
  if cur >= cap then raise exception 'this shift is full (%/%)', cur, cap; end if;
  return new;
end $$;

-- These check the caller's role themselves and also write audit_log, which no
-- client role may insert into, so they have to run as the owner.
alter function public.coordinator_mark_absent(uuid, uuid) security definer;
alter function public.mark_attendance(uuid, uuid, public.assignment_status) security definer;
alter function public.export_my_data() security definer;
alter function public.erase_my_data() security definer;

do $$
declare def text := pg_get_functiondef('public.offline_checkin_reconcile(jsonb)'::regprocedure);
begin
  -- `<>` let a coordinator through on shifts that have no coordinator.
  if position('s_row.coordinator_id <> me_v' in def) = 0 then raise exception 'offline_checkin_reconcile changed'; end if;
  execute replace(def, 's_row.coordinator_id <> me_v', 's_row.coordinator_id is distinct from me_v');
end $$;
alter function public.offline_checkin_reconcile(jsonb) security definer;

-- Re-scanning a pass used to turn "present" into "late". Now the first scan
-- wins and the caller learns it was a repeat.
create or replace function public.coordinator_check_in(token text, shift uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  vid uuid := app_qr_verify(token);
  s public.shifts%rowtype; a public.assignments%rowtype; v public.volunteers%rowtype;
  already boolean;
begin
  if not public.can_manage_shift(shift) then raise exception 'you do not run this shift'; end if;
  if vid is null then raise exception 'invalid or expired pass'; end if;
  select * into s from public.shifts where id = shift;
  select * into v from public.volunteers where id = vid;
  insert into public.assignments(shift_id, volunteer_id) values (shift, vid) on conflict do nothing;
  select * into a from public.assignments where shift_id = shift and volunteer_id = vid for update;
  already := a.checked_in_at is not null;
  if not already then
    update public.assignments
       set checked_in_at = now(),
           status = case when now() > s.starts_at + (app_late_threshold() || ' minutes')::interval
                         then 'late' else 'present' end::public.assignment_status
     where shift_id = shift and volunteer_id = vid returning * into a;
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (auth.uid(), app_role(), 'checkin', 'assignments', vid,
            jsonb_build_object('shift_id', shift, 'status', a.status));
  end if;
  return jsonb_build_object('volunteer_id', vid, 'shift_id', shift, 'status', a.status,
    'checked_in_at', a.checked_in_at, 'already', already,
    'name', public.short_name(v.first_name, v.last_name));
end $$;

create or replace function public.coordinator_check_out(token text, shift uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  vid uuid := app_qr_verify(token);
  a public.assignments%rowtype; v public.volunteers%rowtype;
begin
  if not public.can_manage_shift(shift) then raise exception 'you do not run this shift'; end if;
  if vid is null then raise exception 'invalid or expired pass'; end if;
  select * into v from public.volunteers where id = vid;
  update public.assignments set checked_out_at = coalesce(checked_out_at, now())
   where shift_id = shift and volunteer_id = vid and checked_in_at is not null returning * into a;
  if not found then raise exception 'this volunteer has not checked in to this shift'; end if;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'checkout', 'assignments', vid,
          jsonb_build_object('shift_id', shift, 'minutes_worked', a.minutes_worked));
  return jsonb_build_object('volunteer_id', vid, 'shift_id', shift,
    'checked_in_at', a.checked_in_at, 'checked_out_at', a.checked_out_at,
    'minutes_worked', a.minutes_worked, 'name', public.short_name(v.first_name, v.last_name));
end $$;

create or replace function public.announce(
  title text, body text default null, event_name text default null,
  shift uuid default null, send_at timestamptz default now()
) returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if shift is null and event_name is null then raise exception 'announce: give event_name or shift'; end if;
  if not (app_role_is_at_least('organizer') or (shift is not null and public.i_coordinate(shift))) then
    raise exception 'not allowed';
  end if;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at, created_by)
  select distinct a.volunteer_id, 'announcement', announce.title, announce.body, announce.shift,
         announce.send_at, auth.uid()
    from public.assignments a join public.shifts s on s.id = a.shift_id
   where case when announce.shift is not null then s.id = announce.shift else s.event = event_name end;
  get diagnostics n = row_count;
  return n;
end $$;


-- =========================================================================
-- GRANTS
-- =========================================================================
-- Row access is decided by RLS; these only open the door to it.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.volunteers, public.shifts,
  public.assignments, public.events, public.notifications to authenticated;
grant select on public.audit_log, public.access_requests to authenticated;
grant select, insert on public.messages to authenticated;
grant select on public.volunteers_organizer, public.volunteers_coordinator, public.volunteers_self,
  public.shift_coverage, public.uncovered_shifts, public.hours_by_volunteer, public.hours_by_event
  to authenticated;

-- New RPCs are for signed-in users only.
do $$
declare f text;
begin
  foreach f in array array[
    'my_volunteer_id()', 'i_coordinate(uuid)', 'can_manage_shift(uuid)', 'on_my_team(uuid)',
    'ensure_my_account()', 'review_access_request(uuid, boolean)', 'staff_volunteers()',
    'app_schedule()', 'can_message(uuid)', 'register_for_shift(uuid)',
    'confirm_my_shift(uuid, boolean)', 'assign_to_shift(uuid, uuid)', 'shift_candidates(uuid)',
    'invite_to_shift(uuid, uuid[])', 'shift_invites(uuid)', 'request_help(uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
