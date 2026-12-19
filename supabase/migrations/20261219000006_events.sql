-- Events: the top-level container for shifts, with a location, timezone and
-- a geofence. Location pings from the checked-in volunteer's phone decide
-- whether their assignment should be marked `may_have_left`.
--
-- GDPR: location is PII with its own purpose and retention. The volunteer
-- consents explicitly in the app and the retention sweep hard-deletes pings
-- 24h after the event ends.

create extension if not exists postgis;


-- EVENTS -------------------------------------------------------------------
create table public.events (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  name text not null,
  description text,
  timezone text not null default 'Europe/Chisinau',
  starts_at timestamptz not null,
  ends_at   timestamptz not null check (ends_at > starts_at),
  address text,
  location geography(Point, 4326),   -- WGS84 lat/lng
  geofence_radius_m int not null default 150 check (geofence_radius_m between 20 and 5000),
  presence_grace_sec int not null default 600 check (presence_grace_sec between 60 and 3600),
  owner_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.events (starts_at);
create index events_location_gix on public.events using gist (location);

create trigger trg_events_touch
  before update on public.events
  for each row execute function public.touch_updated_at();

create trigger trg_events_audit
  after insert or update or delete on public.events
  for each row execute function public.audit_trigger();


-- Attach shifts to an event (keeps the free-text `event` column for legacy)
alter table public.shifts
  add column event_id uuid references public.events(id) on delete cascade;
create index on public.shifts (event_id);


-- VOLUNTEER LOCATIONS ------------------------------------------------------
-- One row per ping while the volunteer is checked in. Short-lived data.
create table public.volunteer_locations (
  id bigserial primary key,
  volunteer_id uuid not null references public.volunteers(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  at timestamptz not null default now(),
  location geography(Point, 4326) not null,
  accuracy_m real,
  inside_fence boolean not null,
  distance_m real not null,
  consent_given_at timestamptz not null default now(),
  retention_until timestamptz not null
);
create index on public.volunteer_locations (volunteer_id, at desc);
create index on public.volunteer_locations (event_id, at desc);
create index vloc_location_gix on public.volunteer_locations using gist (location);


-- Expand the assignment state enum
alter type public.assignment_status add value if not exists 'may_have_left';


-- Record a volunteer's current location. Called by the phone client while
-- the assignment is in `present` state. Updates `may_have_left` based on
-- geofence + grace window.
create or replace function public.record_my_location(
  v_lat double precision,
  v_lng double precision,
  v_accuracy_m real default null
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  me_id uuid;
  ev public.events%rowtype;
  pt geography := st_setsrid(st_makepoint(v_lng, v_lat), 4326)::geography;
  dist real;
  inside boolean;
  hits int;
  last_inside timestamptz;
begin
  -- Which assignment are we talking about? Pick the volunteer's current one
  -- (checked-in, event ongoing).
  select v.id into me_id from public.volunteers v where v.auth_user_id = auth.uid();
  if me_id is null then
    raise exception 'no volunteer record for the current user';
  end if;

  select e.* into ev
    from public.events e
    join public.shifts s on s.event_id = e.id
    join public.assignments a on a.shift_id = s.id
   where a.volunteer_id = me_id
     and a.status in ('present', 'may_have_left')
     and now() between e.starts_at and e.ends_at + interval '2 hours'
   order by e.starts_at desc
   limit 1;

  if ev.id is null then
    raise exception 'no active event for this volunteer';
  end if;
  if ev.location is null then
    raise exception 'event % has no geofence center set', ev.id;
  end if;

  dist := st_distance(ev.location, pt);
  inside := dist <= ev.geofence_radius_m;

  insert into public.volunteer_locations(
    volunteer_id, event_id, location, accuracy_m, inside_fence, distance_m,
    retention_until
  ) values (
    me_id, ev.id, pt, v_accuracy_m, inside, dist,
    ev.ends_at + interval '24 hours'
  );

  -- "may have left" if the newest ping is outside AND no inside ping in the
  -- last presence_grace_sec seconds.
  select max(at) into last_inside
    from public.volunteer_locations
   where volunteer_id = me_id and event_id = ev.id and inside_fence;

  if not inside and (last_inside is null
                     or now() - last_inside > (ev.presence_grace_sec || ' seconds')::interval) then
    update public.assignments a
       set status = 'may_have_left'
      from public.shifts s
     where a.shift_id = s.id
       and s.event_id = ev.id
       and a.volunteer_id = me_id
       and a.status = 'present';
  elsif inside then
    update public.assignments a
       set status = 'present'
      from public.shifts s
     where a.shift_id = s.id
       and s.event_id = ev.id
       and a.volunteer_id = me_id
       and a.status = 'may_have_left';
  end if;

  return jsonb_build_object(
    'inside_fence', inside,
    'distance_m', round(dist::numeric, 1),
    'radius_m', ev.geofence_radius_m,
    'event_id', ev.id,
    'event_name', ev.name
  );
end $$;


-- Background sweep. Scheduled every minute by pg_cron. For every present
-- volunteer whose most recent ping is older than 2 * grace, flip to
-- `may_have_left`.
create or replace function public.refresh_may_have_left()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := 0;
begin
  with stale as (
    select a.shift_id, a.volunteer_id
      from public.assignments a
      join public.shifts s on s.id = a.shift_id
      join public.events e on e.id = s.event_id
     where a.status = 'present'
       and e.ends_at + interval '2 hours' >= now()
       and (
         select coalesce(max(vl.at), 'epoch'::timestamptz)
           from public.volunteer_locations vl
          where vl.volunteer_id = a.volunteer_id and vl.event_id = e.id
       ) < now() - (2 * e.presence_grace_sec || ' seconds')::interval
  )
  update public.assignments a
     set status = 'may_have_left'
    from stale
   where a.shift_id = stale.shift_id and a.volunteer_id = stale.volunteer_id;
  get diagnostics n = row_count;
  return n;
end $$;


-- Location data retention: the main sweep now also handles pings.
-- Drop the old 2-column version first; Postgres refuses to change RETURNS TABLE
-- shape with CREATE OR REPLACE.
drop function if exists public.gdpr_retention_sweep();
create or replace function public.gdpr_retention_sweep()
returns table(blanked int, deleted int, locations_deleted int)
language plpgsql security definer set search_path = public, pg_temp as $$
declare b int := 0; d int := 0; l int := 0;
begin
  with blanked_rows as (
    update public.volunteers
       set phone_e164_enc = null, email_enc = null, age_enc = null,
           phone_raw = null, availability_raw = null,
           deleted_at = coalesce(deleted_at, now())
     where retention_until is not null
       and retention_until + interval '30 days' <= now()
       and (phone_e164_enc is not null or email_enc is not null
            or age_enc is not null)
     returning id
  ) select count(*) into b from blanked_rows;

  with deleted_rows as (
    delete from public.volunteers
     where retention_until is not null
       and retention_until + interval '90 days' <= now()
     returning id
  ) select count(*) into d from deleted_rows;

  with gone as (
    delete from public.volunteer_locations
     where retention_until <= now()
     returning id
  ) select count(*) into l from gone;

  insert into public.audit_log(actor_role, action, target_table, diff)
  values ('system', 'retention_sweep', 'volunteers',
          jsonb_build_object('blanked', b, 'deleted', d, 'locations_deleted', l));

  return query select b, d, l;
end $$;


-- RLS -------------------------------------------------------------------
alter table public.events enable row level security;
alter table public.volunteer_locations enable row level security;

-- events: signed-in users read all, admin/organizer write
create policy events_read_all on public.events
  for select using (auth.uid() is not null);
create policy events_write_organizer on public.events
  for all using (app_role_is_at_least('organizer'))
  with check (app_role_is_at_least('organizer'));

-- volunteer_locations: volunteer sees own; coordinator sees own-shift
-- volunteers; organizer/admin see all.
create policy vloc_self on public.volunteer_locations
  for all using (
    volunteer_id = (
      select v.id from public.volunteers v where v.auth_user_id = auth.uid()
    )
  );
create policy vloc_coord on public.volunteer_locations
  for select using (
    app_role() = 'coordinator'
    and event_id in (
      select s.event_id from public.shifts s
      where s.coordinator_id = (
        select v.id from public.volunteers v where v.auth_user_id = auth.uid()
      )
    )
  );
create policy vloc_organizer on public.volunteer_locations
  for all using (app_role_is_at_least('organizer'))
  with check (app_role_is_at_least('organizer'));
