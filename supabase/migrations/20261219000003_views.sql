-- Role-aware views. The server returns these instead of the raw table so the
-- frontend cannot bypass PII hiding. SECURITY INVOKER means RLS applies.

-- Organizer: full plaintext
create view public.volunteers_organizer with (security_invoker = true) as
select
  id, auth_user_id, dedupe_key,
  first_name, last_name,
  app_pii_decrypt(phone_e164_enc) as phone_e164,
  phone_raw,
  app_pii_decrypt(email_enc) as email,
  app_pii_decrypt(age_enc)::int as age,
  availability, availability_raw,
  source_files, consent_given_at, purpose, retention_until,
  created_at, updated_at, deleted_at
from public.volunteers
where deleted_at is null;

-- Coordinator: phone shown only for volunteers assigned to their shifts; no
-- email, no age, no raw phone. RLS has already narrowed rows to visible ones.
create view public.volunteers_coordinator with (security_invoker = true) as
select
  v.id, v.dedupe_key, v.first_name, v.last_name,
  case
    when exists (
      select 1 from public.assignments a
      join public.shifts s on s.id = a.shift_id
      where a.volunteer_id = v.id
        and s.coordinator_id = (
          select vv.id from public.volunteers vv where vv.auth_user_id = auth.uid()
        )
    )
    then app_pii_decrypt(v.phone_e164_enc)
    else null
  end as phone_e164,
  v.availability, v.source_files
from public.volunteers v
where v.deleted_at is null;

-- Volunteer: own record; phone/email revealed to self.
create view public.volunteers_self with (security_invoker = true) as
select
  id, dedupe_key, first_name, last_name,
  app_pii_decrypt(phone_e164_enc) as phone_e164,
  app_pii_decrypt(email_enc) as email,
  app_pii_decrypt(age_enc)::int as age,
  availability, availability_raw, source_files,
  consent_given_at, purpose, retention_until, created_at
from public.volunteers
where auth_user_id = auth.uid() and deleted_at is null;

-- Public schedule (no PII at all). First name + last initial only.
create view public.schedule_public with (security_invoker = true) as
select
  s.id as shift_id, s.event, s.room, s.task, s.description,
  s.starts_at, s.ends_at, s.min_headcount, s.max_headcount,
  (
    select count(*) from public.assignments a where a.shift_id = s.id
  ) as assigned_count,
  (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'first_name', v.first_name,
        'last_initial', left(coalesce(v.last_name, ''), 1)
      )
    ), '[]'::jsonb)
    from public.assignments a
    join public.volunteers v on v.id = a.volunteer_id
    where a.shift_id = s.id and v.deleted_at is null
  ) as assigned_display
from public.shifts s;
