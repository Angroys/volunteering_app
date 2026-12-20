-- Names, availability, messages, notifications and access requests encrypted.
--
-- The tables move to the schema `sealed` and keep only ciphertext. A view with
-- the old name and columns stays in `public`, so existing queries work. The
-- views run with the caller's rights: the tables' own policies still decide.

create schema sealed;
revoke all on schema sealed from public, anon;
grant usage on schema sealed to authenticated, service_role;

-- Stable, so a view only decrypts the columns a query asks for.
alter function app_pii_key() stable;
alter function app_pii_decrypt(bytea) stable;

-- The key is 32 random bytes already, so no slow key stretching per value.
create function app_seal(plaintext text)
returns bytea language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare k text := app_pii_key();
begin
  if plaintext is null or plaintext = '' then return null; end if;
  if k is null then raise exception 'pii_master is missing from the vault'; end if;
  return pgp_sym_encrypt(plaintext, k, 'cipher-algo=aes256, compress-algo=0, s2k-count=1024');
end $$;
revoke execute on function app_seal(text) from public, anon;
grant execute on function app_seal(text) to authenticated, service_role;
grant execute on function app_pii_decrypt(bytea) to service_role;

-- The same for phone, email and age from now on. Values written earlier still open.
create or replace function app_pii_encrypt(plaintext text)
returns bytea language sql security definer set search_path = public, pg_temp as $$ select app_seal(plaintext) $$;

-- Import keys hold an email, phone or name. A keyed hash still finds the same
-- person again. Account keys only hold the user id.
create function app_blind(k text)
returns text language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare secret text := app_pii_key();
begin
  if k is null or k like 'auth:%' or k ~ '^h1:[0-9a-f]{64}$' then return k; end if;
  if secret is null then raise exception 'pii_master is missing from the vault'; end if;
  return 'h1:' || encode(hmac('dedupe:' || k, secret, 'sha256'), 'hex');
end $$;
revoke execute on function app_blind(text) from public, anon, authenticated;

drop view public.hours_by_volunteer, public.volunteers_coordinator, public.volunteers_organizer, public.volunteers_self;

-- The data -------------------------------------------------------------------
-- Copying must not touch updated_at or write the old values to the audit log.
alter table public.volunteers disable trigger user;

alter table public.volunteers
  add column first_name_enc bytea, add column last_name_enc bytea, add column phone_raw_enc bytea,
  add column availability_enc bytea, add column availability_raw_enc bytea;
update public.volunteers set
  first_name_enc = app_seal(first_name), last_name_enc = app_seal(last_name), phone_raw_enc = app_seal(phone_raw),
  availability_enc = app_seal(nullif(availability, '[]'::jsonb)::text), availability_raw_enc = app_seal(availability_raw),
  dedupe_key = app_blind(dedupe_key);

alter table public.messages add column body_enc bytea;
update public.messages set body_enc = app_seal(body);

alter table public.access_requests add column full_name_enc bytea, add column email_enc bytea, add column organization_enc bytea;
update public.access_requests set
  full_name_enc = app_seal(full_name), email_enc = app_seal(email), organization_enc = app_seal(organization);

alter table public.notifications add column title_enc bytea, add column body_enc bytea;
update public.notifications set title_enc = app_seal(title), body_enc = app_seal(body);

-- The audit log kept whole rows. Their personal fields become one sealed value.
create function pg_temp.seal_row(r jsonb) returns jsonb language sql as $$
  select case when jsonb_typeof(r) = 'object' then
    (r - keys) || jsonb_build_object('sealed', encode(app_seal(
      (select jsonb_object_agg(k, v)::text from jsonb_each(r) x(k, v) where k = any(keys))), 'hex'))
    else r end
  from (select array['first_name','last_name','phone_raw','availability','availability_raw','dedupe_key'] as keys) f
$$;
update public.audit_log set diff = diff
    || case when diff ? 'old' then jsonb_build_object('old', pg_temp.seal_row(diff -> 'old')) else '{}' end
    || case when diff ? 'new' then jsonb_build_object('new', pg_temp.seal_row(diff -> 'new')) else '{}' end
 where target_table = 'volunteers' and jsonb_typeof(diff) = 'object' and (diff ? 'old' or diff ? 'new');

-- Every value must come back before its plain column goes.
do $$
begin
  if exists (select 1 from public.volunteers where
       app_pii_decrypt(first_name_enc) is distinct from nullif(first_name, '')
       or app_pii_decrypt(last_name_enc) is distinct from nullif(last_name, '')
       or app_pii_decrypt(phone_raw_enc) is distinct from nullif(phone_raw, '')
       or coalesce(app_pii_decrypt(availability_enc)::jsonb, '[]') is distinct from availability
       or app_pii_decrypt(availability_raw_enc) is distinct from nullif(availability_raw, ''))
     or exists (select 1 from public.messages where app_pii_decrypt(body_enc) is distinct from body)
     or exists (select 1 from public.access_requests where
       app_pii_decrypt(full_name_enc) is distinct from nullif(full_name, '') or app_pii_decrypt(email_enc) is distinct from nullif(email, '')
       or app_pii_decrypt(organization_enc) is distinct from nullif(organization, ''))
     or exists (select 1 from public.notifications where
       app_pii_decrypt(title_enc) is distinct from nullif(title, '') or app_pii_decrypt(body_enc) is distinct from nullif(body, '')) then
    raise exception 'a value did not survive encryption, nothing was changed';
  end if;
end $$;

alter table public.volunteers drop column first_name, drop column last_name, drop column phone_raw,
  drop column availability, drop column availability_raw;
alter table public.messages drop column body, alter column body_enc set not null;
alter table public.access_requests drop column full_name, drop column email, drop column organization,
  alter column email_enc set not null;
alter table public.notifications drop column title, drop column body;

alter table public.volunteers enable trigger user;
alter table public.volunteers set schema sealed;
alter table public.messages set schema sealed;
alter table public.access_requests set schema sealed;
alter table public.notifications set schema sealed;
revoke all on all tables in schema sealed from anon;

-- Triggers on the tables ------------------------------------------------------
create function sealed.blind_key() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.dedupe_key := app_blind(new.dedupe_key);
  return new;
end $$;
create trigger volunteers_blind_key before insert or update of dedupe_key on sealed.volunteers
  for each row execute function sealed.blind_key();

create or replace function public.apply_signup_details() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare meta jsonb;
begin
  if new.auth_user_id is null or (tg_op = 'UPDATE' and old.auth_user_id is not null) then return new; end if;
  select raw_user_meta_data into meta from auth.users where id = new.auth_user_id;
  if new.age_enc is null and meta ->> 'age' ~ '^\d{2}$' then
    new.age_enc := app_pii_encrypt(meta ->> 'age');
  end if;
  if new.availability_enc is null then
    new.availability_enc := app_seal(nullif(public.clean_slots(meta -> 'availability'), '[]'::jsonb)::text);
  end if;
  return new;
end $$;

create or replace function public.notify_access_request() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  select id, 'access', 'New access request: ' || left(app_pii_decrypt(new.full_name_enc), 80), new.role, new.user_id
    from public.staff_ids(case new.role when 'organizer' then array['admin'] else array['organizer', 'admin'] end) id;
  return null;
end $$;

-- volunteers ------------------------------------------------------------------
create view public.volunteers with (security_invoker = true) as
select id, auth_user_id, dedupe_key,
       app_pii_decrypt(first_name_enc) as first_name, app_pii_decrypt(last_name_enc) as last_name,
       phone_e164_enc, app_pii_decrypt(phone_raw_enc) as phone_raw, email_enc, age_enc,
       coalesce(app_pii_decrypt(availability_enc)::jsonb, '[]'::jsonb) as availability,
       app_pii_decrypt(availability_raw_enc) as availability_raw,
       source_files, consent_given_at, purpose, retention_until, created_at, updated_at, deleted_at,
       lang, notify_off, share_events
  from sealed.volunteers;

-- These run as the caller, so the policies on the tables apply to the write.
create function sealed.volunteers_insert() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.id := coalesce(new.id, gen_random_uuid());
  new.created_at := coalesce(new.created_at, now());
  new.updated_at := coalesce(new.updated_at, now());
  insert into sealed.volunteers(id, auth_user_id, dedupe_key, first_name_enc, last_name_enc, phone_e164_enc, phone_raw_enc,
    email_enc, age_enc, availability_enc, availability_raw_enc, source_files, consent_given_at, purpose, retention_until,
    created_at, updated_at, deleted_at, lang, notify_off, share_events)
  values (new.id, new.auth_user_id, new.dedupe_key, app_seal(new.first_name), app_seal(new.last_name), new.phone_e164_enc,
    app_seal(new.phone_raw), new.email_enc, new.age_enc, app_seal(nullif(new.availability, '[]'::jsonb)::text),
    app_seal(new.availability_raw), coalesce(new.source_files, '{}'), new.consent_given_at, new.purpose, new.retention_until,
    new.created_at, new.updated_at, new.deleted_at, coalesce(new.lang, 'en'), coalesce(new.notify_off, '{}'), coalesce(new.share_events, true));
  return new;
end $$;
create trigger volunteers_insert instead of insert on public.volunteers
  for each row execute function sealed.volunteers_insert();

-- Only changed fields are written, so two edits at once don't undo each other.
create function sealed.volunteers_update() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  update sealed.volunteers t set
    auth_user_id = case when new.auth_user_id is distinct from old.auth_user_id then new.auth_user_id else t.auth_user_id end,
    dedupe_key = case when new.dedupe_key is distinct from old.dedupe_key then new.dedupe_key else t.dedupe_key end,
    first_name_enc = case when new.first_name is distinct from old.first_name then app_seal(new.first_name) else t.first_name_enc end,
    last_name_enc = case when new.deleted_at is not null and new.last_name is null then null when new.last_name is distinct from old.last_name then app_seal(new.last_name) else t.last_name_enc end,
    phone_e164_enc = case when new.phone_e164_enc is distinct from old.phone_e164_enc then new.phone_e164_enc else t.phone_e164_enc end,
    phone_raw_enc = case when new.deleted_at is not null and new.phone_raw is null then null when new.phone_raw is distinct from old.phone_raw then app_seal(new.phone_raw) else t.phone_raw_enc end,
    email_enc = case when new.email_enc is distinct from old.email_enc then new.email_enc else t.email_enc end,
    age_enc = case when new.age_enc is distinct from old.age_enc then new.age_enc else t.age_enc end,
    availability_enc = case when new.availability is distinct from old.availability
                            then app_seal(nullif(new.availability, '[]'::jsonb)::text) else t.availability_enc end,
    availability_raw_enc = case when new.deleted_at is not null and new.availability_raw is null then null when new.availability_raw is distinct from old.availability_raw
                                then app_seal(new.availability_raw) else t.availability_raw_enc end,
    source_files = case when new.source_files is distinct from old.source_files then new.source_files else t.source_files end,
    consent_given_at = case when new.consent_given_at is distinct from old.consent_given_at then new.consent_given_at else t.consent_given_at end,
    purpose = case when new.purpose is distinct from old.purpose then new.purpose else t.purpose end,
    retention_until = case when new.retention_until is distinct from old.retention_until then new.retention_until else t.retention_until end,
    deleted_at = case when new.deleted_at is distinct from old.deleted_at then new.deleted_at else t.deleted_at end,
    lang = case when new.lang is distinct from old.lang then new.lang else t.lang end,
    notify_off = case when new.notify_off is distinct from old.notify_off then new.notify_off else t.notify_off end,
    share_events = case when new.share_events is distinct from old.share_events then new.share_events else t.share_events end
  -- Someone deleted while this waited must stay erased.
  where t.id = old.id and t.deleted_at is not distinct from old.deleted_at;
  if not found then return null; end if; -- the caller may read this row but not change it
  return new;
end $$;
create trigger volunteers_update instead of update on public.volunteers
  for each row execute function sealed.volunteers_update();

-- messages ----------------------------------------------------------------------
create view public.messages with (security_invoker = true) as
select id, sender_id, recipient_id, app_pii_decrypt(body_enc) as body, created_at from sealed.messages;

create function sealed.messages_insert() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.body is null or length(trim(new.body)) not between 1 and 2000 then
    raise exception 'a message needs 1 to 2000 characters' using errcode = 'check_violation';
  end if;
  new.id := coalesce(new.id, gen_random_uuid());
  new.created_at := coalesce(new.created_at, now());
  insert into sealed.messages(id, sender_id, recipient_id, body_enc, created_at)
  values (new.id, new.sender_id, new.recipient_id, app_seal(new.body), new.created_at);
  return new;
end $$;
create trigger messages_insert instead of insert on public.messages
  for each row execute function sealed.messages_insert();

-- access_requests -----------------------------------------------------------------
create view public.access_requests with (security_invoker = true) as
select id, user_id, role, app_pii_decrypt(full_name_enc) as full_name, app_pii_decrypt(email_enc) as email,
       app_pii_decrypt(organization_enc) as organization, status, created_at, reviewed_at, reviewed_by
  from sealed.access_requests;

-- One request per person: a second one is skipped, as before.
create function sealed.access_requests_insert() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.id := coalesce(new.id, gen_random_uuid());
  new.created_at := coalesce(new.created_at, now());
  new.status := coalesce(new.status, 'pending');
  insert into sealed.access_requests(id, user_id, role, full_name_enc, email_enc, organization_enc, status, created_at, reviewed_at, reviewed_by)
  values (new.id, new.user_id, new.role, app_seal(new.full_name), app_seal(new.email), app_seal(new.organization),
          new.status, new.created_at, new.reviewed_at, new.reviewed_by)
  on conflict (user_id) do nothing;
  if not found then return null; end if;
  return new;
end $$;
create trigger access_requests_insert instead of insert on public.access_requests
  for each row execute function sealed.access_requests_insert();

-- notifications -------------------------------------------------------------------
create view public.notifications with (security_invoker = true) as
select id, volunteer_id, kind, coalesce(app_pii_decrypt(title_enc), '') as title, app_pii_decrypt(body_enc) as body,
       shift_id, send_at, read_at, created_at, created_by, muted, pushed_at
  from sealed.notifications;

create function sealed.notifications_insert() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.id := coalesce(new.id, gen_random_uuid());
  new.send_at := coalesce(new.send_at, now());
  new.created_at := coalesce(new.created_at, now());
  insert into sealed.notifications(id, volunteer_id, kind, title_enc, body_enc, shift_id, send_at, read_at, created_at, created_by, pushed_at)
  values (new.id, new.volunteer_id, new.kind, app_seal(new.title), app_seal(new.body), new.shift_id, new.send_at, new.read_at,
          new.created_at, new.created_by, new.pushed_at);
  return new;
end $$;
create trigger notifications_insert instead of insert on public.notifications
  for each row execute function sealed.notifications_insert();

revoke all on public.volunteers, public.messages, public.access_requests, public.notifications from public, anon, authenticated;
grant select, insert, update, delete on public.volunteers, public.messages, public.access_requests to authenticated;
grant select, insert, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.volunteers, public.messages, public.access_requests, public.notifications to service_role;

-- The views that were dropped above --------------------------------------------------
create view public.volunteers_self with (security_invoker = true) as
select id, dedupe_key, first_name, last_name, app_pii_decrypt(phone_e164_enc) as phone_e164, app_pii_decrypt(email_enc) as email,
       app_pii_decrypt(age_enc)::int as age, availability, availability_raw, source_files, consent_given_at, purpose,
       retention_until, created_at
  from public.volunteers where auth_user_id = auth.uid() and deleted_at is null;

create view public.volunteers_organizer with (security_invoker = true) as
select id, auth_user_id, dedupe_key, first_name, last_name, app_pii_decrypt(phone_e164_enc) as phone_e164, phone_raw,
       app_pii_decrypt(email_enc) as email, app_pii_decrypt(age_enc)::int as age, availability, availability_raw, source_files,
       consent_given_at, purpose, retention_until, created_at, updated_at, deleted_at
  from public.volunteers where deleted_at is null;

-- Runs with the owner's rights and does its own check, so it reads the table directly.
create view public.volunteers_coordinator with (security_barrier = true) as
select v.id, app_pii_decrypt(v.first_name_enc) as first_name, app_pii_decrypt(v.last_name_enc) as last_name,
       app_pii_decrypt(v.phone_e164_enc) as phone_e164,
       coalesce(app_pii_decrypt(v.availability_enc)::jsonb, '[]'::jsonb) as availability
  from sealed.volunteers v
 where v.deleted_at is null and (app_role_is_at_least('organizer') or public.on_my_team(v.id));

create view public.hours_by_volunteer with (security_invoker = true) as
select v.id as volunteer_id, app_pii_decrypt(v.first_name_enc) as first_name, app_pii_decrypt(v.last_name_enc) as last_name,
       coalesce(sum(a.minutes_worked), 0)::numeric / 60.0 as hours
  from sealed.volunteers v left join public.assignments a on a.volunteer_id = v.id
 where v.deleted_at is null group by v.id;

revoke all on public.volunteers_self, public.volunteers_organizer, public.volunteers_coordinator, public.hours_by_volunteer from public, anon, authenticated;
grant select on public.volunteers_self, public.volunteers_organizer, public.volunteers_coordinator, public.hours_by_volunteer to authenticated;
grant all on public.volunteers_self, public.volunteers_organizer, public.volunteers_coordinator, public.hours_by_volunteer to service_role;

-- Functions that look people up by their import key, or skip a double request ---------
do $$
declare
  fix record;
  def text;
begin
  for fix in select * from (values
    ('record_consent', 'where dedupe_key = v_dedupe_key', 'where dedupe_key = app_blind(v_dedupe_key)'),
    ('queue_account_invites', 'v.dedupe_key = any(keys)', 'v.dedupe_key in (select app_blind(k) from unnest(keys) k)'),
    ('ensure_my_account', E'\n    on conflict (user_id) do nothing;', ';')
  ) f(fn, was, becomes) loop
    select pg_get_functiondef(oid) into strict def from pg_proc where pronamespace = 'public'::regnamespace and proname = fix.fn;
    if position(fix.was in def) = 0 then raise exception '% does not look as expected', fix.fn; end if;
    execute replace(def, fix.was, fix.becomes);
  end loop;
end $$;

notify pgrst, 'reload schema';
