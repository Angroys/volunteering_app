-- Volunteering app · initial schema
-- Three tables (volunteers, shifts, assignments) with column-level PII encryption
-- via pgcrypto. The encryption key lives in Supabase Vault so no plaintext key
-- sits in SQL or app code.

create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";
create extension if not exists supabase_vault;

-- Store the master encryption secret in Vault. The key id is read by the
-- app_pii_* functions below, never by application code.
-- Run once, via the dashboard or:
--   select vault.create_secret('<32-byte base64>', 'pii_master', 'PII column encryption key');
-- (The migration cannot create a secret because Vault requires an authenticated owner.)


-- helper: fetch the Vault secret by name, cached for the connection
create or replace function app_pii_key() returns text
language sql security definer set search_path = vault, pg_temp as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'pii_master' limit 1
$$;

create or replace function app_pii_encrypt(plaintext text)
returns bytea language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if plaintext is null or plaintext = '' then return null; end if;
  return pgp_sym_encrypt(plaintext, app_pii_key(),
    'cipher-algo=aes256, compress-algo=0');
end $$;

create or replace function app_pii_decrypt(cipher bytea)
returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if cipher is null then return null; end if;
  return pgp_sym_decrypt(cipher, app_pii_key());
exception when others then
  return null;
end $$;


-- ROLES --------------------------------------------------------------------
-- A user's role is on their JWT as custom claim app_metadata.role.
-- Helper that reads it; defaults to 'volunteer'.
create or replace function app_role() returns text
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true)::jsonb
             #>> '{app_metadata,role}', ''),
    'volunteer'
  )
$$;


-- VOLUNTEERS ---------------------------------------------------------------
create table public.volunteers (
  id uuid primary key default uuid_generate_v4(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  dedupe_key text unique not null,

  first_name text,
  last_name text,
  phone_e164_enc bytea,
  phone_raw text,
  email_enc bytea,
  age_enc bytea,

  availability jsonb not null default '[]'::jsonb,
  availability_raw text,
  source_files text[] not null default '{}',

  consent_given_at timestamptz,
  purpose text not null,
  retention_until timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.volunteers (deleted_at);
create index on public.volunteers (retention_until) where deleted_at is null;


-- SHIFTS -------------------------------------------------------------------
create table public.shifts (
  id uuid primary key default uuid_generate_v4(),
  dedupe_key text unique not null,
  event text not null,
  room text,
  task text,
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  min_headcount int not null default 1 check (min_headcount >= 1),
  max_headcount int check (max_headcount is null or max_headcount >= min_headcount),
  coordinator_id uuid references public.volunteers(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.shifts (event);
create index on public.shifts (starts_at);


-- ASSIGNMENTS --------------------------------------------------------------
create type public.assignment_status as enum ('planned', 'present', 'late', 'absent');

create table public.assignments (
  shift_id uuid not null references public.shifts(id) on delete cascade,
  volunteer_id uuid not null references public.volunteers(id) on delete cascade,
  status public.assignment_status not null default 'planned',
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  minutes_worked int generated always as (
    case
      when checked_in_at is not null and checked_out_at is not null
      then greatest(0, extract(epoch from (checked_out_at - checked_in_at))::int / 60)
      else 0
    end
  ) stored,
  primary key (shift_id, volunteer_id)
);
create index on public.assignments (volunteer_id);


-- AUDIT LOG (GDPR Art. 30 record of processing activities) ----------------
create table public.audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_id uuid,              -- auth.users.id of the caller
  actor_role text,
  action text not null,       -- 'insert' | 'update' | 'delete' | 'export' | 'erase' | 'login'
  target_table text,
  target_id uuid,
  diff jsonb                   -- {old, new} for writes; purpose for reads
);
create index on public.audit_log (actor_id, at desc);
create index on public.audit_log (target_table, target_id);


-- updated_at trigger
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger trg_volunteers_touch
  before update on public.volunteers
  for each row execute function public.touch_updated_at();


-- audit trigger
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  actor uuid := nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid;
  role_ text := app_role();
  diff jsonb;
begin
  if (tg_op = 'DELETE') then
    diff := jsonb_build_object('old', to_jsonb(old));
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (actor, role_, 'delete', tg_table_name, old.id, diff);
    return old;
  elsif (tg_op = 'UPDATE') then
    diff := jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new));
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (actor, role_, 'update', tg_table_name, new.id, diff);
    return new;
  else
    diff := jsonb_build_object('new', to_jsonb(new));
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (actor, role_, 'insert', tg_table_name, new.id, diff);
    return new;
  end if;
end $$;

create trigger trg_volunteers_audit
  after insert or update or delete on public.volunteers
  for each row execute function public.audit_trigger();
create trigger trg_shifts_audit
  after insert or update or delete on public.shifts
  for each row execute function public.audit_trigger();
create trigger trg_assignments_audit
  after insert or update or delete on public.assignments
  for each row execute function public.audit_trigger();
