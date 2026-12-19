-- QR-based check-in / check-out with short-lived JWTs.
--
-- Each QR carries a signed JWT (HS256) with sub = volunteer_id and a
-- 2-minute default TTL. The volunteer's phone rotates the token locally
-- (fetching a fresh one every ~90s), so a screenshot of the code stops
-- working almost immediately. Verification runs server-side; the HMAC key
-- lives in Supabase Vault (secret name 'qr_jwt_secret').

create extension if not exists pgjwt with schema extensions;


-- Fetch secret from Vault.
create or replace function app_qr_jwt_secret() returns text
language sql security definer set search_path = vault, pg_temp as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'qr_jwt_secret' limit 1
$$;


-- Issue a check-in JWT for a given volunteer. ttl_sec clamped to [30, 600].
create or replace function app_qr_issue(volunteer_id uuid, ttl_sec int default 120)
returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  ttl int := greatest(30, least(600, coalesce(ttl_sec, 120)));
  now_s bigint := extract(epoch from now())::bigint;
  payload json;
begin
  payload := json_build_object(
    'sub',  volunteer_id::text,
    'kind', 'checkin_qr',
    'iat',  now_s,
    'exp',  now_s + ttl
  );
  return extensions.sign(payload, app_qr_jwt_secret(), 'HS256');
end $$;


-- Verify a JWT; return volunteer_id or null when forged / expired / malformed.
create or replace function app_qr_verify(token text)
returns uuid language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  rec record;
  claims jsonb;
  vid uuid;
begin
  begin
    select * into rec from extensions.verify(token, app_qr_jwt_secret(), 'HS256');
  exception when others then
    return null;
  end;
  if rec is null or not rec.valid then return null; end if;
  claims := rec.payload;
  if (claims ->> 'kind') is distinct from 'checkin_qr' then return null; end if;
  if (claims ->> 'exp')::bigint < extract(epoch from now())::bigint then return null; end if;
  begin
    vid := (claims ->> 'sub')::uuid;
  exception when others then return null; end;
  return vid;
end $$;


-- "Late" threshold in minutes after shift start.
create or replace function app_late_threshold() returns int
language sql stable as $$ select 15 $$;


-- My QR, rotated by the client every ~90s. Short TTL by default.
create or replace function public.my_qr_token(ttl_sec int default 120) returns text
language plpgsql security invoker set search_path = public, pg_temp as $$
declare vid uuid;
begin
  select id into vid from public.volunteers where auth_user_id = auth.uid();
  if vid is null then raise exception 'no volunteer record'; end if;
  return app_qr_issue(vid, ttl_sec);
end $$;


-- Organizer / coordinator may issue a QR for a volunteer they can see.
create or replace function public.volunteer_qr_token(target_volunteer uuid, ttl_sec int default 120)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (
    app_role_is_at_least('organizer')
    or (
      app_role() = 'coordinator'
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
end $$;


-- Coordinator scans a volunteer's QR → check-in.
create or replace function public.coordinator_check_in(token text, shift uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  vid uuid;
  s_row public.shifts%rowtype;
  me_v uuid;
  a_row public.assignments%rowtype;
  new_status public.assignment_status;
begin
  vid := app_qr_verify(token);
  if vid is null then raise exception 'qr: invalid or expired token'; end if;

  select * into s_row from public.shifts where id = shift;
  if not found then raise exception 'shift not found'; end if;

  if app_role() = 'coordinator' then
    select id into me_v from public.volunteers where auth_user_id = auth.uid();
    if s_row.coordinator_id is distinct from me_v then
      raise exception 'coordinator does not own shift %', shift;
    end if;
  elsif not app_role_is_at_least('organizer') then
    raise exception 'not allowed to check in';
  end if;

  select * into a_row from public.assignments where shift_id = shift and volunteer_id = vid;
  if not found then
    insert into public.assignments(shift_id, volunteer_id, status)
    values (shift, vid, 'planned')
    returning * into a_row;
  end if;

  new_status := case
    when s_row.starts_at is not null
         and now() > s_row.starts_at + (app_late_threshold() || ' minutes')::interval
    then 'late'::public.assignment_status
    else 'present'::public.assignment_status
  end;

  update public.assignments
     set status = new_status,
         checked_in_at = coalesce(checked_in_at, now())
   where shift_id = shift and volunteer_id = vid
   returning * into a_row;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'checkin', 'assignments', vid,
          jsonb_build_object('shift_id', shift, 'status', new_status));

  return jsonb_build_object(
    'volunteer_id', vid,
    'shift_id', shift,
    'status', new_status,
    'checked_in_at', a_row.checked_in_at
  );
end $$;


create or replace function public.coordinator_check_out(token text, shift uuid)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  vid uuid; s_row public.shifts%rowtype; me_v uuid; a_row public.assignments%rowtype;
begin
  vid := app_qr_verify(token);
  if vid is null then raise exception 'qr: invalid or expired token'; end if;

  select * into s_row from public.shifts where id = shift;
  if not found then raise exception 'shift not found'; end if;

  if app_role() = 'coordinator' then
    select id into me_v from public.volunteers where auth_user_id = auth.uid();
    if s_row.coordinator_id is distinct from me_v then
      raise exception 'coordinator does not own shift %', shift;
    end if;
  elsif not app_role_is_at_least('organizer') then
    raise exception 'not allowed to check out';
  end if;

  update public.assignments
     set checked_out_at = coalesce(checked_out_at, now())
   where shift_id = shift and volunteer_id = vid
   returning * into a_row;
  if not found then
    raise exception 'no assignment for volunteer % on shift %', vid, shift;
  end if;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'checkout', 'assignments', vid,
          jsonb_build_object('shift_id', shift,
                             'minutes_worked', a_row.minutes_worked));

  return jsonb_build_object(
    'volunteer_id', vid,
    'shift_id', shift,
    'checked_out_at', a_row.checked_out_at,
    'minutes_worked', a_row.minutes_worked
  );
end $$;


create or replace function public.coordinator_mark_absent(target_volunteer uuid, shift uuid)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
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

  update public.assignments
     set status = 'absent'
   where shift_id = shift and volunteer_id = target_volunteer;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'mark_absent', 'assignments', target_volunteer,
          jsonb_build_object('shift_id', shift));
end $$;
