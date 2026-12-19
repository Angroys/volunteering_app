-- Row-Level Security · one policy block per role.

alter table public.volunteers enable row level security;
alter table public.shifts     enable row level security;
alter table public.assignments enable row level security;
alter table public.audit_log  enable row level security;

-- VOLUNTEERS ---------------------------------------------------------------
-- Organizer: full read/write
create policy vol_organizer_all on public.volunteers
  for all using (app_role() = 'organizer') with check (app_role() = 'organizer');

-- Coordinator: read-only on volunteers assigned to their shifts; no PII decrypt.
create policy vol_coordinator_read on public.volunteers
  for select using (
    app_role() = 'coordinator'
    and exists (
      select 1
      from public.assignments a
      join public.shifts s on s.id = a.shift_id
      where a.volunteer_id = volunteers.id
        and s.coordinator_id = (
          select v.id from public.volunteers v
          where v.auth_user_id = auth.uid()
        )
    )
  );

-- Volunteer: read/update own row only
create policy vol_self_read on public.volunteers
  for select using (auth.uid() = auth_user_id);
create policy vol_self_update on public.volunteers
  for update using (auth.uid() = auth_user_id) with check (auth.uid() = auth_user_id);


-- SHIFTS -------------------------------------------------------------------
-- Everyone signed in can read the published schedule (no PII in this table)
create policy shifts_read_all on public.shifts
  for select using (auth.uid() is not null);

create policy shifts_organizer_write on public.shifts
  for all using (app_role() = 'organizer') with check (app_role() = 'organizer');

create policy shifts_coordinator_update on public.shifts
  for update using (
    app_role() = 'coordinator'
    and coordinator_id = (
      select v.id from public.volunteers v where v.auth_user_id = auth.uid()
    )
  );


-- ASSIGNMENTS --------------------------------------------------------------
-- Volunteer: sees own assignments
create policy assign_self_read on public.assignments
  for select using (
    volunteer_id = (
      select v.id from public.volunteers v where v.auth_user_id = auth.uid()
    )
  );

-- Coordinator: read + update check-in state for their shifts
create policy assign_coord_access on public.assignments
  for all using (
    app_role() = 'coordinator'
    and shift_id in (
      select s.id from public.shifts s
      where s.coordinator_id = (
        select v.id from public.volunteers v where v.auth_user_id = auth.uid()
      )
    )
  );

create policy assign_organizer_all on public.assignments
  for all using (app_role() = 'organizer') with check (app_role() = 'organizer');


-- AUDIT LOG ----------------------------------------------------------------
-- Readable only to organizer; writes only via trigger (which runs SECURITY
-- DEFINER, bypassing RLS).
create policy audit_organizer_read on public.audit_log
  for select using (app_role() = 'organizer');
