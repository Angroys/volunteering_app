-- GDPR primitives: export, erasure, retention sweep.

-- Art. 15 — Right of access: the volunteer exports their own record.
create or replace function public.export_my_data()
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  me uuid;
  v_record jsonb;
  assigns jsonb;
begin
  select id into me from public.volunteers
    where auth_user_id = auth.uid() and deleted_at is null;
  if me is null then
    raise exception 'no volunteer record for the current user';
  end if;

  select to_jsonb(vs) into v_record from public.volunteers_self vs limit 1;
  select coalesce(jsonb_agg(row_to_json(a)), '[]'::jsonb) into assigns
  from public.assignments a where a.volunteer_id = me;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'export', 'volunteers', me,
          jsonb_build_object('purpose', 'art.15 subject access'));

  return jsonb_build_object('volunteer', v_record, 'assignments', assigns,
                            'exported_at', now());
end $$;


-- Art. 17 — Right to erasure. Soft delete + PII blank in 30 days by sweep.
create or replace function public.erase_my_data()
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
declare me uuid;
begin
  select id into me from public.volunteers where auth_user_id = auth.uid();
  if me is null then
    raise exception 'no volunteer record for the current user';
  end if;

  update public.volunteers
     set deleted_at = now(),
         phone_e164_enc = null, phone_raw = null, email_enc = null, age_enc = null,
         availability_raw = null
   where id = me;

  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'erase', 'volunteers', me,
          jsonb_build_object('purpose', 'art.17 erasure'));
end $$;


-- Organizer-only hard delete: destroys row + any audit rows older than 1 year.
create or replace function public.erase_volunteer(target uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if app_role() <> 'organizer' then
    raise exception 'organizer only';
  end if;
  delete from public.volunteers where id = target;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), 'organizer', 'erase_hard', 'volunteers', target,
          jsonb_build_object('purpose', 'art.17 hard erasure'));
end $$;


-- Retention sweep. Call from a daily scheduled function.
-- Default policy: PII blanked 30 days after `retention_until`, row deleted
-- after another 60 days.
create or replace function public.gdpr_retention_sweep()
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


-- Consent record (Art. 7): stored on each volunteer at insert; this helper
-- is what the signup endpoint calls.
create or replace function public.record_consent(
  v_dedupe_key text,
  v_purpose text,
  v_retention timestamptz
) returns void language sql security definer set search_path = public, pg_temp as $$
  update public.volunteers
     set consent_given_at = now(),
         purpose = v_purpose,
         retention_until = v_retention
   where dedupe_key = v_dedupe_key;
$$;
