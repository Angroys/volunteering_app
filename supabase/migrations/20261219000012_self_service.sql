-- Self-service: leave and swap shifts, edit your own profile, delete your
-- account; organizers edit and delete events and shifts and upload photos.

-- =========================================================================
-- AGE LIMIT AND DRAFT EVENTS
-- =========================================================================
-- null = we don't know their age.
create or replace function public.old_enough(volunteer uuid, event uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when e.min_age is null then true
              else app_pii_decrypt(v.age_enc)::int >= e.min_age end
    from public.events e, public.volunteers v where e.id = event and v.id = volunteer
$$;
revoke execute on function public.old_enough(uuid, uuid) from public, anon, authenticated;

-- Drafts are for organizers, and for people already on the event or invited.
create or replace function public.event_visible(event uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app_role_is_at_least('organizer')
      or exists (select 1 from public.events e where e.id = event_visible.event and e.published_at is not null)
      or exists (select 1 from public.shifts s where s.event_id = event_visible.event and (
           s.coordinator_id = public.my_volunteer_id()
           or exists (select 1 from public.assignments a
                       where a.shift_id = s.id and a.volunteer_id = public.my_volunteer_id())
           or exists (select 1 from public.notifications n
                       where n.shift_id = s.id and n.kind = 'invite' and n.volunteer_id = public.my_volunteer_id())))
$$;

create or replace function public.app_schedule() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is null then '[]'::jsonb else
    coalesce(jsonb_agg(to_jsonb(e) - 'owner_user_id'
                       || jsonb_build_object('shifts', public.app_shifts(e.id))
                       order by e.starts_at), '[]'::jsonb) end
  from public.events e where public.event_visible(e.id)
$$;

create or replace function public.register_for_shift(shift uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id(); s public.shifts%rowtype; ok boolean;
begin
  if me is null then raise exception 'no volunteer record'; end if;
  select * into s from public.shifts where id = shift;
  if not found or not public.event_visible(s.event_id) then raise exception 'shift not found'; end if;
  if s.ends_at < now() then raise exception 'this shift is over'; end if;
  if exists (select 1 from public.assignments where shift_id = shift and volunteer_id = me) then return; end if;
  ok := public.old_enough(me, s.event_id);
  if ok is null then raise exception 'this event has an age limit, add your age to your profile first'; end if;
  if not ok then raise exception 'you are too young for this event'; end if;
  if public.overlapping_shift(me, shift) then
    raise exception 'you already have a shift at that time';
  end if;
  insert into public.assignments(shift_id, volunteer_id) values (shift, me);
end $$;

-- Staff can place someone whose age is unknown (imports often lack it), but
-- never someone known to be too young.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.assign_to_shift(uuid, uuid)'::regprocedure);
  if position('insert into public.assignments' in def) = 0 then raise exception 'assign_to_shift changed'; end if;
  execute replace(def, 'insert into public.assignments',
    'if public.old_enough(volunteer, s.event_id) = false then raise exception ''volunteer is too young for this event''; end if;
  insert into public.assignments');

  def := pg_get_functiondef('public.shift_candidates(uuid)'::regprocedure);
  if position('v.consent_given_at is not null' in def) = 0 then raise exception 'shift_candidates changed'; end if;
  execute replace(def, 'v.consent_given_at is not null',
    'v.consent_given_at is not null and public.old_enough(v.id, s.event_id) is distinct from false');

  def := pg_get_functiondef('public.assign_volunteers(text)'::regprocedure);
  if position('vv.consent_given_at is not null' in def) = 0 then raise exception 'assign_volunteers changed'; end if;
  execute replace(def, 'vv.consent_given_at is not null',
    'vv.consent_given_at is not null and public.old_enough(vv.id, s.event_id) is distinct from false');
end $$;


-- =========================================================================
-- MY PROFILE
-- =========================================================================
-- Auto-assign casts these values for everyone at once, so one malformed slot
-- would stop it for the whole event. Keep only well-formed ones.
create or replace function public.clean_slots(slots jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'weekday', (s ->> 'weekday')::int, 'start', s ->> 'start', 'end', s ->> 'end')), '[]'::jsonb)
    from (select s from jsonb_array_elements(
            case when jsonb_typeof(slots) = 'array' then slots else '[]'::jsonb end) s limit 30) x
   where jsonb_typeof(s) = 'object'
     and s ->> 'weekday' ~ '^(-1|[0-6])$'
     and s ->> 'start' ~ '^([01]\d|2[0-3]):[0-5]\d$'
     and s ->> 'end' ~ '^([01]\d|2[0-3]):[0-5]\d$'
     and s ->> 'start' < s ->> 'end'
$$;

create or replace function public.update_my_profile(
  first_name text, last_name text, phone text, age int, availability jsonb
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if nullif(trim(update_my_profile.first_name), '') is null then raise exception 'add your first name'; end if;
  if age is not null and age not between 10 and 120 then raise exception 'check your age'; end if;
  update public.volunteers v
     set first_name = left(trim(update_my_profile.first_name), 80),
         last_name = left(nullif(trim(update_my_profile.last_name), ''), 80),
         phone_e164_enc = case when phone is not null then app_pii_encrypt(phone) end,
         phone_raw = null,
         age_enc = case when update_my_profile.age is not null then app_pii_encrypt(update_my_profile.age::text) end,
         availability = public.clean_slots(update_my_profile.availability)
   where v.id = public.my_volunteer_id() and v.deleted_at is null;
  if not found then raise exception 'no volunteer record'; end if;
end $$;

-- Age and availability typed at sign-up, applied once when the record is made
-- or linked. An imported record keeps what it already has.
create or replace function public.apply_signup_details() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare meta jsonb;
begin
  if new.auth_user_id is null or (tg_op = 'UPDATE' and old.auth_user_id is not null) then return new; end if;
  select raw_user_meta_data into meta from auth.users where id = new.auth_user_id;
  if new.age_enc is null and meta ->> 'age' ~ '^\d{2}$' then
    new.age_enc := app_pii_encrypt(meta ->> 'age');
  end if;
  if new.availability = '[]'::jsonb then
    new.availability := public.clean_slots(meta -> 'availability');
  end if;
  return new;
end $$;
revoke execute on function public.apply_signup_details() from public, anon, authenticated;
create trigger volunteers_signup_details before insert or update of auth_user_id on public.volunteers
  for each row execute function public.apply_signup_details();

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id();
begin
  if app_role() = 'admin' then raise exception 'admin accounts are removed from the command line'; end if;
  if me is null then raise exception 'no volunteer record'; end if;
  delete from public.assignments a using public.shifts s
   where s.id = a.shift_id and a.volunteer_id = me and a.checked_in_at is null
     and (s.starts_at is null or s.starts_at > now());
  update public.shifts set coordinator_id = null where coordinator_id = me and ends_at > now();
  perform public.erase_my_data();
  update public.volunteers set first_name = 'Deleted volunteer', last_name = null, availability = '[]' where id = me;
  delete from auth.users where id = auth.uid();
end $$;


-- =========================================================================
-- LEAVE AND SWAP
-- =========================================================================
create table public.shift_swaps (
  id uuid primary key default uuid_generate_v4(),
  requester uuid not null references public.volunteers(id) on delete cascade,
  from_shift uuid not null references public.shifts(id) on delete cascade,
  to_shift uuid not null references public.shifts(id) on delete cascade,
  partner uuid references public.volunteers(id) on delete cascade,  -- null: anyone on to_shift
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (from_shift <> to_shift)
);
create unique index on public.shift_swaps (requester, from_shift) where status = 'pending';
create index on public.shift_swaps (to_shift) where status = 'pending';
alter table public.shift_swaps enable row level security;  -- reached through the functions below only

-- On the shift, not checked in, and it hasn't started.
create or replace function public.can_give_up(volunteer uuid, shift uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.assignments a join public.shifts s on s.id = a.shift_id
                  where a.shift_id = shift and a.volunteer_id = volunteer
                    and a.checked_in_at is null and s.starts_at > now())
$$;
revoke execute on function public.can_give_up(uuid, uuid) from public, anon, authenticated;

create or replace function public.leave_shift(shift uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.volunteers%rowtype; s public.shifts%rowtype;
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  select * into s from public.shifts where id = shift;
  if not exists (select 1 from public.assignments where shift_id = shift and volunteer_id = me.id) then
    raise exception 'you are not on this shift';
  end if;
  if not public.can_give_up(me.id, shift) then
    raise exception 'this shift has already started, message your coordinator instead';
  end if;
  delete from public.assignments where shift_id = shift and volunteer_id = me.id;
  update public.shift_swaps set status = 'cancelled', decided_at = now()
   where requester = me.id and from_shift = shift and status = 'pending';
  if s.coordinator_id is not null then
    insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
    values (s.coordinator_id, 'left', public.short_name(me.first_name, me.last_name) || ' left the shift',
            coalesce(s.task, s.event), shift, auth.uid());
  end if;
end $$;

-- Who could trade. Their short names are already on the schedule.
create or replace function public.swap_partners(shift uuid) returns table (id uuid, name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select v.id, public.short_name(v.first_name, v.last_name)
    from public.assignments a join public.volunteers v on v.id = a.volunteer_id
    join public.shifts s on s.id = a.shift_id
   where a.shift_id = shift and v.deleted_at is null and v.id <> public.my_volunteer_id()
     and public.event_visible(s.event_id) and public.can_give_up(v.id, shift)
   order by 2
$$;

create or replace function public.request_swap(from_shift uuid, to_shift uuid, partner uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id(); t public.shifts%rowtype; swap uuid;
begin
  select * into t from public.shifts where id = to_shift;
  if not public.can_give_up(me, from_shift) then raise exception 'you can only swap a shift that hasn''t started'; end if;
  if t.id is null or not public.event_visible(t.event_id) or t.starts_at <= now() then raise exception 'that shift is not available'; end if;
  if exists (select 1 from public.assignments a where a.shift_id = to_shift and a.volunteer_id = me) then
    raise exception 'you are already on that shift';
  end if;
  if public.old_enough(me, t.event_id) is not true then raise exception 'that event has an age limit'; end if;
  if partner is not null and not public.can_give_up(partner, to_shift) then raise exception 'that person is no longer on the shift'; end if;
  if exists (select 1 from public.shift_swaps w where w.requester = me and w.from_shift = request_swap.from_shift and w.status = 'pending') then
    raise exception 'you already offered this shift, cancel that request first';
  end if;
  insert into public.shift_swaps(requester, from_shift, to_shift, partner)
  values (me, request_swap.from_shift, request_swap.to_shift, request_swap.partner) returning id into swap;
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  select a.volunteer_id, 'swap_request', 'Shift swap offer', coalesce(t.task, t.event), auth.uid()
    from public.assignments a
   where a.shift_id = to_shift and (partner is null or a.volunteer_id = partner);
  return swap;
end $$;

-- Mine, the ones sent to me, and open offers for a shift I'm on.
create or replace function public.my_swaps()
returns table (id uuid, mine boolean, from_shift jsonb, to_shift jsonb, requester text, partner text,
               status text, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select public.my_volunteer_id() as id),
  side as (select s.id, jsonb_build_object('id', s.id, 'event', s.event, 'task', coalesce(s.task, s.room),
                    'starts_at', s.starts_at, 'ends_at', s.ends_at) as j from public.shifts s)
  select w.id, w.requester = me.id, f.j, t.j, public.short_name(r.first_name, r.last_name),
         public.short_name(p.first_name, p.last_name), w.status, w.created_at
    from me, public.shift_swaps w
    join side f on f.id = w.from_shift join side t on t.id = w.to_shift
    join public.volunteers r on r.id = w.requester
    left join public.volunteers p on p.id = w.partner
   where (w.requester = me.id or w.partner = me.id
          or (w.partner is null and w.status = 'pending' and public.can_give_up(me.id, w.to_shift)))
     and (w.status <> 'pending' or public.can_give_up(w.requester, w.from_shift))
   order by w.created_at desc limit 50
$$;

create or replace function public.cancel_swap(swap uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.shift_swaps set status = 'cancelled', decided_at = now()
   where id = swap and requester = public.my_volunteer_id() and status = 'pending';
  if not found then raise exception 'this request is already closed'; end if;
end $$;

create or replace function public.answer_swap(swap uuid, accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id(); w public.shift_swaps%rowtype; ev_from uuid; ev_to uuid;
begin
  select * into w from public.shift_swaps where id = swap for update;
  if w.id is null or w.requester = me or (w.partner is not null and w.partner <> me)
     or (w.partner is null and not public.can_give_up(me, w.to_shift)) then
    raise exception 'this request is not for you';
  end if;
  if w.status <> 'pending' then raise exception 'this request is already closed'; end if;

  if accept then
    -- One order for everybody, so two swaps can't wait on each other.
    perform 1 from public.shifts where id in (w.from_shift, w.to_shift) order by id for update;
    if not public.can_give_up(w.requester, w.from_shift) or not public.can_give_up(me, w.to_shift) then
      raise exception 'one of you is no longer free to swap';
    end if;
    select event_id into ev_from from public.shifts where id = w.from_shift;
    select event_id into ev_to from public.shifts where id = w.to_shift;
    if public.old_enough(me, ev_from) is not true or public.old_enough(w.requester, ev_to) is not true then
      raise exception 'the age limit doesn''t allow this swap';
    end if;
    if exists (select 1 from public.assignments where (shift_id = w.from_shift and volunteer_id = me)
                                                   or (shift_id = w.to_shift and volunteer_id = w.requester)) then
      raise exception 'one of you is already on both shifts';
    end if;
    delete from public.assignments where (shift_id = w.from_shift and volunteer_id = w.requester)
                                      or (shift_id = w.to_shift and volunteer_id = me);
    if public.overlapping_shift(w.requester, w.to_shift) or public.overlapping_shift(me, w.from_shift) then
      raise exception 'the swap clashes with another shift one of you has';
    end if;
    insert into public.assignments(shift_id, volunteer_id) values (w.to_shift, w.requester), (w.from_shift, me);
    insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
    select s.coordinator_id, 'swap', 'Two volunteers swapped shifts', coalesce(s.task, s.event), s.id, auth.uid()
      from public.shifts s where s.id in (w.from_shift, w.to_shift) and s.coordinator_id is not null;
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (auth.uid(), app_role(), 'swap', 'assignments', w.requester,
            jsonb_build_object('from', w.from_shift, 'to', w.to_shift, 'with', me));
  end if;

  update public.shift_swaps set partner = me, decided_at = now(),
         status = case when accept then 'accepted' else 'declined' end where id = swap;
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  select w.requester, 'swap', case when accept then 'Your swap was accepted' else 'Your swap was declined' end,
         coalesce(s.task, s.event), auth.uid() from public.shifts s where s.id = w.to_shift;
end $$;


-- =========================================================================
-- DELETE EVENTS AND SHIFTS
-- =========================================================================
-- Deleting cascades to attendance, and with it the hours people earned.
create or replace function public.delete_shifts(ids uuid[], what text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  if exists (select 1 from public.assignments where shift_id = any(ids) and checked_in_at is not null) then
    raise exception 'people already checked in, deleting this would erase their hours';
  end if;
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  select distinct p.id, 'cancelled', 'Cancelled: ' || what, 'You no longer have a shift there.', auth.uid()
    from (select a.volunteer_id as id from public.assignments a join public.shifts s on s.id = a.shift_id
           where s.id = any(ids) and s.ends_at > now()
          union select s.coordinator_id from public.shifts s where s.id = any(ids) and s.ends_at > now()) p
   where p.id is not null;
  delete from public.shifts where id = any(ids);
end $$;
revoke execute on function public.delete_shifts(uuid[], text) from public, anon, authenticated;

create or replace function public.delete_shift(shift uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.shifts%rowtype;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  select * into s from public.shifts where id = shift;
  if s.id is null then raise exception 'shift not found'; end if;
  perform public.delete_shifts(array[shift], concat_ws(', ', s.task, s.event));
end $$;

create or replace function public.delete_event(event uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.events%rowtype;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  select * into e from public.events where id = event;
  if e.id is null then raise exception 'event not found'; end if;
  perform public.delete_shifts(array(select s.id from public.shifts s where s.event_id = e.id), e.name);
  delete from public.events where id = e.id;
end $$;


-- =========================================================================
-- EVENT PHOTOS
-- =========================================================================
create table public.event_images (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null check (length(data) <= 2097152),
  created_at timestamptz not null default now()
);
alter table public.event_images enable row level security;
create policy event_images_write on public.event_images
  for insert with check (app_role_is_at_least('organizer'));
create policy event_images_read on public.event_images
  for select using (app_role_is_at_least('organizer'));
grant select, insert on public.event_images to authenticated;

create or replace function public.event_image(image uuid) returns table (type text, data bytea)
language sql stable security definer set search_path = public, pg_temp as $$
  select i.type, i.data from public.event_images i where i.id = image
$$;
grant execute on function public.event_image(uuid) to anon, authenticated;


-- =========================================================================
-- GRANTS
-- =========================================================================
do $$
declare f text;
begin
  foreach f in array array[
    'event_visible(uuid)', 'clean_slots(jsonb)', 'update_my_profile(text, text, text, int, jsonb)',
    'delete_my_account()', 'leave_shift(uuid)', 'swap_partners(uuid)', 'request_swap(uuid, uuid, uuid)',
    'my_swaps()', 'cancel_swap(uuid)', 'answer_swap(uuid, boolean)', 'delete_shift(uuid)', 'delete_event(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
