-- Remove the geofence / location-ping feature. Events stay (schedule,
-- address, timezone). Shifts keep their event_id FK.
--
-- Postgres can't drop an enum value in-place, so 'may_have_left' remains in
-- public.assignment_status. It is harmless while unused and can be migrated
-- out later by rebuilding the type.

-- Unschedule the cron job if present. pg_cron is installed under pg_catalog
-- on Supabase; the cron schema is 'cron'.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobname)
      from cron.job where jobname = 'refresh_may_have_left';
  end if;
end $$;

-- Downgrade stranded may_have_left rows to absent so FK reads stay sane.
update public.assignments set status = 'absent' where status = 'may_have_left';

-- Functions and the pings table go.
drop function if exists public.refresh_may_have_left();
drop function if exists public.record_my_location(double precision, double precision, real);
drop table if exists public.volunteer_locations;

-- Rebuild the sweep without the locations_deleted column.
drop function if exists public.gdpr_retention_sweep();
create function public.gdpr_retention_sweep()
returns table(blanked int, deleted int)
language plpgsql security definer set search_path = public, pg_temp as $$
declare b int := 0; d int := 0;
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

  insert into public.audit_log(actor_role, action, target_table, diff)
  values ('system', 'retention_sweep', 'volunteers',
          jsonb_build_object('blanked', b, 'deleted', d));

  return query select b, d;
end $$;

-- Drop the geofence columns from events; the table itself stays for
-- schedule + address.
alter table public.events
  drop column if exists location,
  drop column if exists geofence_radius_m,
  drop column if exists presence_grace_sec;
