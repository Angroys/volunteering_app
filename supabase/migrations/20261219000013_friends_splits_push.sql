-- Organizers approve who joins an event. Friends, split shifts, notification choices, phone push, uploads in parts,
-- and safe account linking now that emails are no longer confirmed.

-- =========================================================================
-- SETTINGS AND NOTIFICATION CHOICES
-- =========================================================================
alter table public.volunteers
  add column lang text not null default 'en' check (lang in ('en', 'ru', 'ro')),
  add column notify_off text[] not null default '{}',
  add column share_events boolean not null default true;

-- muted: the person switched this topic off. The row stays, because invites
-- and reminders are looked up here, but it is neither listed nor pushed.
alter table public.notifications
  add column muted boolean not null default false,
  add column pushed_at timestamptz;
-- Reminders queued for later still go to phones.
update public.notifications set pushed_at = now() where send_at <= now();
-- An invite here lets someone onto a shift, so nobody may turn their own
-- notices into one. Marking as read is all the app needs.
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
create index notifications_to_push on public.notifications (send_at) where pushed_at is null and not muted;

-- Kinds without a topic (cancelled, help, assigned, announcements) always arrive.
create or replace function public.notify_topic(kind text) returns text
language sql immutable as $$
  select case kind when 'reminder' then 'reminders' when 'invite' then 'spots' when 'message' then 'messages'
                   when 'friend' then 'friends' when 'access' then 'access' when 'understaffed' then 'understaffed'
                   when 'left' then 'replacement' when 'swap' then 'replacement'
                   when 'coordinating' then 'assignments' when 'handover' then 'handover'
                   when 'join' then 'joins' end
$$;

create or replace function public.notification_muted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  select coalesce(public.notify_topic(new.kind) = any(v.notify_off), false) into new.muted
    from public.volunteers v where v.id = new.volunteer_id;
  new.muted := coalesce(new.muted, false);
  return new;
end $$;
create trigger notifications_muted before insert on public.notifications
  for each row execute function public.notification_muted();

create or replace function public.my_settings() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('lang', lang, 'notify_off', notify_off, 'share_events', share_events)
    from public.volunteers where id = public.my_volunteer_id()
$$;

-- null leaves a setting as it is.
create or replace function public.update_my_settings(lang text, notify_off text[], share_events boolean) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.volunteers v
     set lang = coalesce(update_my_settings.lang, v.lang),
         notify_off = coalesce(update_my_settings.notify_off, v.notify_off),
         share_events = coalesce(update_my_settings.share_events, v.share_events)
   where v.id = public.my_volunteer_id();
  -- Reminders are queued days ahead; they follow the new choice too.
  update public.notifications n
     set muted = coalesce(public.notify_topic(n.kind) = any(update_my_settings.notify_off), false)
   where update_my_settings.notify_off is not null and n.volunteer_id = public.my_volunteer_id() and n.send_at > now()
$$;


-- =========================================================================
-- PUSH
-- =========================================================================
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null references public.volunteers(id) on delete cascade,
  -- The server posts to this address, so only the browsers' own push services.
  endpoint text not null unique check (length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))/'),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (volunteer_id);
alter table public.push_subscriptions enable row level security;  -- functions only

create or replace function public.save_push(endpoint text, p256dh text, auth text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id();
begin
  if me is null then raise exception 'no volunteer record'; end if;
  insert into public.push_subscriptions as p (volunteer_id, endpoint, p256dh, auth)
  values (me, save_push.endpoint, save_push.p256dh, save_push.auth)
  on conflict on constraint push_subscriptions_endpoint_key do update
     set volunteer_id = excluded.volunteer_id, p256dh = excluded.p256dh, auth = excluded.auth,
         -- saved again on every visit; only a new owner must not get what came before
         created_at = case when p.volunteer_id = excluded.volunteer_id then p.created_at else now() end;
  delete from public.push_subscriptions p where p.volunteer_id = me and p.id not in (
    select q.id from public.push_subscriptions q where q.volunteer_id = me order by q.created_at desc limit 10);
end $$;

create or replace function public.remove_push(endpoint text) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from public.push_subscriptions p
   where p.endpoint = remove_push.endpoint and p.volunteer_id = public.my_volunteer_id()
$$;

-- Server only. Marks a batch as sent and returns one row per device.
create or replace function public.take_push_batch()
returns table (kind text, title text, body text, lang text, role text, subscription uuid, endpoint text, p256dh text, auth text)
language sql security definer set search_path = public, pg_temp as $$
  with due as (
    select n.id from public.notifications n
     where n.pushed_at is null and not n.muted and n.send_at between now() - interval '6 hours' and now()
       -- people without a device would fill the batch and hold up the others
       and exists (select 1 from public.push_subscriptions p where p.volunteer_id = n.volunteer_id and p.created_at <= n.send_at)
     order by n.send_at limit 200 for update skip locked
  ), taken as (
    update public.notifications n set pushed_at = now() from due where n.id = due.id
    returning n.volunteer_id, n.kind, n.title, n.body, n.send_at
  )
  select t.kind, t.title, t.body, v.lang, coalesce(u.raw_app_meta_data ->> 'role', 'volunteer'),
         p.id, p.endpoint, p.p256dh, p.auth
    from taken t
    join public.volunteers v on v.id = t.volunteer_id and v.deleted_at is null
    join auth.users u on u.id = v.auth_user_id
    join public.push_subscriptions p on p.volunteer_id = v.id and p.created_at <= t.send_at
$$;

-- Every minute: wake the API only when there is something to send. The vault
-- secrets are set by hand: push_url and push_secret, and email_on once the
-- server has a mail account.
create extension if not exists pg_net;
create or replace function public.kick_push() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare target text; secret text; mail boolean;
begin
  mail := exists (select 1 from vault.decrypted_secrets where name = 'email_on')
      and exists (select 1 from public.account_invites i join public.volunteers v on v.id = i.volunteer_id
                   where i.sent_at is null and i.tries < 3 and i.queued_at > now() - interval '7 days'
                     and (i.taken_at is null or i.taken_at < now() - interval '10 minutes')
                     and v.auth_user_id is null and v.deleted_at is null and v.email_enc is not null);
  if not mail and not exists (
    select 1 from public.notifications n join public.push_subscriptions p on p.volunteer_id = n.volunteer_id
     where n.pushed_at is null and not n.muted and n.send_at between now() - interval '6 hours' and now()
       and p.created_at <= n.send_at) then
    return;
  end if;
  select decrypted_secret into target from vault.decrypted_secrets where name = 'push_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_secret';
  if target is null or secret is null then return; end if;
  perform net.http_post(url := target, body := '{}'::jsonb, timeout_milliseconds := 30000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Push-Secret', secret));
end $$;


-- =========================================================================
-- FRIENDS
-- =========================================================================
create table public.friendships (
  requester uuid not null references public.volunteers(id) on delete cascade,
  recipient uuid not null references public.volunteers(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  primary key (requester, recipient),
  check (requester <> recipient)
);
create unique index friendships_pair on public.friendships (least(requester, recipient), greatest(requester, recipient));
create index on public.friendships (recipient);
alter table public.friendships enable row level security;  -- functions only

-- The limit counts every request, also to addresses nobody has. Counting only
-- the ones that reached a person would tell which emails have an account.
create table public.friend_tries (
  volunteer_id uuid not null references public.volunteers(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.friend_tries (volunteer_id, created_at);
alter table public.friend_tries enable row level security;  -- functions only

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
                  and ((f.requester = a and f.recipient = b) or (f.requester = b and f.recipient = a)))
$$;

-- By email, the answer never tells whether that person has an account. By
-- name, only people on the same events are searched; their names are already
-- on the schedule.
create or replace function public.request_friend(who text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.volunteers%rowtype; them uuid; found int; f public.friendships%rowtype; q text := lower(trim(who));
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  if me.id is null then raise exception 'no volunteer record'; end if;
  if (select count(*) from public.friend_tries t where t.volunteer_id = me.id and t.created_at > now() - interval '30 days') >= 50 then
    raise exception 'too many friend requests, try again later';
  end if;
  insert into public.friend_tries(volunteer_id) values (me.id);
  if position('@' in q) > 0 then
    select v.id into them from auth.users u join public.volunteers v on v.auth_user_id = u.id
     where lower(u.email) = q and v.deleted_at is null;
    if them is null then return; end if;
    if them = me.id then raise exception 'that is your own account'; end if;
  else
    select count(*), (array_agg(v.id))[1] into found, them from public.volunteers v
     where v.auth_user_id is not null and v.deleted_at is null and v.id <> me.id
       and q in (lower(concat_ws(' ', v.first_name, v.last_name)), lower(public.short_name(v.first_name, v.last_name)))
       and exists (select 1 from public.assignments a join public.shifts s on s.id = a.shift_id
                     join public.shifts mine on mine.event_id = s.event_id
                     join public.assignments b on b.shift_id = mine.id and b.volunteer_id = me.id
                    where a.volunteer_id = v.id);
    if found = 0 then raise exception 'nobody with that name is on your events, try their email'; end if;
    if found > 1 then raise exception 'several people have that name, use their email'; end if;
  end if;

  select * into f from public.friendships
   where (requester = me.id and recipient = them) or (requester = them and recipient = me.id) for update;
  if f.requester = me.id or f.status = 'accepted' then return; end if;  -- asked before, or friends already
  if f.status = 'pending' then
    perform public.answer_friend(them, true);
    return;
  end if;
  -- They asked once and I said no; now I'm the one asking.
  delete from public.friendships where requester = them and recipient = me.id;
  insert into public.friendships(requester, recipient) values (me.id, them) on conflict do nothing;
  insert into public.notifications(volunteer_id, kind, title, created_by)
  values (them, 'friend', 'Friend request from ' || public.short_name(me.first_name, me.last_name), auth.uid());
end $$;

create or replace function public.answer_friend(requester uuid, accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.volunteers%rowtype;
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  -- A no stays on record, so the same person can't ask again and again.
  update public.friendships f set status = case when accept then 'accepted' else 'declined' end
   where f.requester = answer_friend.requester and f.recipient = me.id and f.status = 'pending';
  if not found then raise exception 'this request is already closed'; end if;
  if accept then
    insert into public.notifications(volunteer_id, kind, title, created_by)
    values (answer_friend.requester, 'friend',
            public.short_name(me.first_name, me.last_name) || ' accepted your friend request', auth.uid());
  end if;
end $$;

create or replace function public.remove_friend(friend uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from public.friendships f where f.status = 'accepted'
     and ((f.requester = friend and f.recipient = public.my_volunteer_id())
       or (f.recipient = friend and f.requester = public.my_volunteer_id()))
$$;

-- Friends with the shifts they share, and requests waiting for my answer.
create or replace function public.my_friends()
returns table (id uuid, name text, status text, shares boolean, shifts jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select public.my_volunteer_id() as id),
  f as (select case when x.requester = me.id then x.recipient else x.requester end as other, x.status
          from public.friendships x, me
         where (x.status = 'accepted' and me.id in (x.requester, x.recipient))
            or (x.status = 'pending' and x.recipient = me.id))
  select v.id, public.short_name(v.first_name, v.last_name), f.status,
         f.status = 'accepted' and v.share_events,
         case when f.status = 'accepted' and v.share_events then
           (select coalesce(jsonb_agg(jsonb_build_object('event_id', s.event_id, 'shift_id', s.id, 'event', s.event,
                                       'task', coalesce(s.task, s.room), 'starts_at', s.starts_at) order by s.starts_at), '[]'::jsonb)
              from public.assignments a join public.shifts s on s.id = a.shift_id
             where a.volunteer_id = v.id and s.ends_at > now() and public.event_visible(s.event_id))
         else '[]'::jsonb end
    from f join public.volunteers v on v.id = f.other and v.deleted_at is null
   order by f.status desc, 2
$$;

-- Events where a friend and I both checked in, for the achievements.
create or replace function public.events_with_friends() returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(distinct s.event_id)::int
    from public.assignments a join public.shifts s on s.id = a.shift_id
   where a.volunteer_id = public.my_volunteer_id() and a.checked_in_at is not null
     and exists (select 1 from public.assignments b join public.shifts o on o.id = b.shift_id
                  where o.event_id = s.event_id and b.checked_in_at is not null
                    and public.are_friends(a.volunteer_id, b.volunteer_id))
$$;

create or replace function public.can_message(other uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.are_friends(public.my_volunteer_id(), other) or exists (
    select 1 from public.assignments a join public.shifts s on s.id = a.shift_id
     where (a.volunteer_id = public.my_volunteer_id() and s.coordinator_id = other)
        or (a.volunteer_id = other and s.coordinator_id = public.my_volunteer_id()))
$$;


-- =========================================================================
-- JOINING AN EVENT
-- =========================================================================
-- The first sign-up for an event waits for an organizer. Whoever has a shift
-- on the event is in, and so is anyone staff invited to that shift.
create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete cascade,
  volunteer_id uuid not null references public.volunteers(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  unique (shift_id, volunteer_id)
);
create index on public.join_requests (volunteer_id);
create index on public.join_requests (created_at) where status = 'pending';
alter table public.join_requests enable row level security;  -- functions only

create or replace function public.on_event(volunteer uuid, event uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.assignments a join public.shifts s on s.id = a.shift_id
                  where a.volunteer_id = volunteer and s.event_id = on_event.event)
$$;

drop function public.register_for_shift(uuid);
create function public.register_for_shift(shift uuid) returns text  -- 'joined' or 'requested'
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.volunteers%rowtype; s public.shifts%rowtype; ok boolean; was text;
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  if me.id is null then raise exception 'no volunteer record'; end if;
  select * into s from public.shifts where id = shift;
  if not found or not public.event_visible(s.event_id) then raise exception 'shift not found'; end if;
  if s.ends_at < now() then raise exception 'this shift is over'; end if;
  if exists (select 1 from public.assignments where shift_id = shift and volunteer_id = me.id) then return 'joined'; end if;
  ok := public.old_enough(me.id, s.event_id);
  if ok is null then raise exception 'this event has an age limit, add your age to your profile first'; end if;
  if not ok then raise exception 'you are too young for this event'; end if;
  if public.overlapping_shift(me.id, shift) then
    raise exception 'you already have a shift at that time';
  end if;

  if app_role_is_at_least('organizer') or public.on_event(me.id, s.event_id)
     or exists (select 1 from public.notifications n where n.shift_id = shift and n.kind = 'invite' and n.volunteer_id = me.id) then
    insert into public.assignments(shift_id, volunteer_id) values (shift, me.id);
    delete from public.join_requests where shift_id = shift and volunteer_id = me.id;
    return 'joined';
  end if;

  if public.spots_taken(shift) >= s.max_headcount then
    raise exception 'this shift is full (%/%)', public.spots_taken(shift), s.max_headcount;
  end if;
  select status into was from public.join_requests where shift_id = shift and volunteer_id = me.id;
  if was = 'pending' then return 'requested'; end if;
  if was = 'declined' then raise exception 'the organizer declined your request for this shift'; end if;
  insert into public.join_requests(shift_id, volunteer_id) values (shift, me.id)
  on conflict (shift_id, volunteer_id) do update set status = 'pending', created_at = now(), reviewed_at = null, reviewed_by = null;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  select o, 'join', public.short_name(me.first_name, me.last_name) || ' wants to join', concat_ws(', ', s.task, s.event), shift, auth.uid()
    from public.staff_ids(array['organizer', 'admin']) o
   where not exists (select 1 from public.notifications n  -- taking it back and asking again is no news
                      where n.volunteer_id = o and n.shift_id = shift and n.kind = 'join' and n.created_by = auth.uid()
                        and n.created_at > now() - interval '1 day');
  return 'requested';
end $$;

-- Mine that are waiting or were declined.
create or replace function public.my_join_requests() returns table (shift_id uuid, status text)
language sql stable security definer set search_path = public, pg_temp as $$
  select j.shift_id, j.status from public.join_requests j
   where j.volunteer_id = public.my_volunteer_id() and j.status <> 'approved'
$$;

create or replace function public.cancel_join(shift uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.join_requests where shift_id = shift and volunteer_id = public.my_volunteer_id() and status = 'pending';
  if not found then raise exception 'this request is already closed'; end if;
end $$;

create or replace function public.waiting_joins()
returns table (id uuid, shift_id uuid, name text, email text, age int, created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  return query
  select j.id, j.shift_id, concat_ws(' ', v.first_name, v.last_name), app_pii_decrypt(v.email_enc), app_pii_decrypt(v.age_enc)::int, j.created_at
    from public.join_requests j join public.volunteers v on v.id = j.volunteer_id and v.deleted_at is null
    join public.shifts s on s.id = j.shift_id
   where j.status = 'pending' and (s.ends_at is null or s.ends_at > now())
   order by j.created_at;
end $$;

create or replace function public.review_join(request uuid, approve boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.join_requests%rowtype; s public.shifts%rowtype;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  select * into j from public.join_requests where id = request for update;
  if j.id is null or j.status <> 'pending' then raise exception 'this request is already closed'; end if;
  select * into s from public.shifts where id = j.shift_id;
  if approve and not exists (select 1 from public.assignments where shift_id = s.id and volunteer_id = j.volunteer_id) then
    if s.ends_at < now() then raise exception 'this shift is over'; end if;
    if public.old_enough(j.volunteer_id, s.event_id) is not true then raise exception 'volunteer is too young for this event'; end if;
    if public.overlapping_shift(j.volunteer_id, s.id) then raise exception 'volunteer already has a shift at that time'; end if;
    insert into public.assignments(shift_id, volunteer_id) values (s.id, j.volunteer_id);
  end if;
  update public.join_requests set status = case when approve then 'approved' else 'declined' end,
         reviewed_at = now(), reviewed_by = auth.uid() where id = request;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  values (j.volunteer_id, 'joined', case when approve then 'You’re in: ' else 'Your request was declined: ' end || s.event,
          coalesce(s.task, s.room), s.id, auth.uid());
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), case when approve then 'approve_join' else 'decline_join' end, 'join_requests', j.volunteer_id,
          jsonb_build_object('shift_id', s.id));
end $$;


-- =========================================================================
-- SPLIT SHIFTS
-- =========================================================================
-- Two people on one spot. The second person's row points at the first, and
-- only rows without split_with take up a place.
alter table public.assignments
  add column split_with uuid references public.volunteers(id) on delete set null,
  add column covers_from timestamptz,  -- null: from the start
  add column covers_to timestamptz;    -- null: to the end

create table public.shift_splits (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete cascade,
  requester uuid not null references public.volunteers(id) on delete cascade,
  partner uuid not null references public.volunteers(id) on delete cascade,
  handover_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (requester <> partner)
);
create unique index on public.shift_splits (requester, shift_id) where status = 'pending';
create index on public.shift_splits (partner) where status = 'pending';
alter table public.shift_splits enable row level security;  -- functions only

create or replace function public.shares_spot(volunteer uuid, shift uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.assignments a where a.shift_id = shift
                  and ((a.volunteer_id = volunteer and a.split_with is not null) or a.split_with = volunteer))
$$;

create or replace function public.spots_taken(shift uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.assignments a where a.shift_id = shift and a.split_with is null
$$;

create or replace function public.enforce_headcount() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare cap int; cur int;
begin
  if tg_op = 'UPDATE' and new.shift_id = old.shift_id then return new; end if;
  if new.split_with is not null then return new; end if;
  -- check-in upserts: someone already on the shift takes no new place
  if tg_op = 'INSERT' and exists (select 1 from public.assignments
                                   where shift_id = new.shift_id and volunteer_id = new.volunteer_id) then
    return new;
  end if;
  select max_headcount into cap from public.shifts where id = new.shift_id for update;
  if cap is null then return new; end if;
  select count(*) into cur from public.assignments
   where shift_id = new.shift_id and volunteer_id <> new.volunteer_id and split_with is null;
  if cur >= cap then raise exception 'this shift is full (%/%)', cur, cap; end if;
  return new;
end $$;

-- People the organizer already let onto this event who could take half,
-- friends first. Anyone else has to join the event before.
create or replace function public.split_partners(shift uuid) returns table (id uuid, name text, friend boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select v.id, public.short_name(v.first_name, v.last_name), public.are_friends(public.my_volunteer_id(), v.id)
    from public.shifts s
    join public.volunteers v on v.auth_user_id is not null and v.deleted_at is null and v.id <> public.my_volunteer_id()
   where s.id = split_partners.shift and public.can_give_up(public.my_volunteer_id(), s.id)
     and public.on_event(v.id, s.event_id)
     and v.id is distinct from s.coordinator_id
     and not exists (select 1 from public.assignments a where a.shift_id = s.id and a.volunteer_id = v.id)
     and public.old_enough(v.id, s.event_id) is true
     and not public.overlapping_shift(v.id, s.id)
   order by 3 desc, 2
$$;

create or replace function public.request_split(shift uuid, partner uuid, handover timestamptz) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.volunteers%rowtype; s public.shifts%rowtype; split uuid;
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  select * into s from public.shifts where id = shift;
  if not public.can_give_up(me.id, shift) then raise exception 'you can only split a shift that hasn''t started'; end if;
  if not s.allow_split then raise exception 'this shift can''t be split'; end if;
  if public.shares_spot(me.id, shift) then raise exception 'you already share this shift'; end if;
  if handover < s.starts_at + interval '15 minutes' or handover > s.ends_at - interval '15 minutes' or handover is null then
    raise exception 'pick a handover time during the shift';
  end if;
  if not exists (select 1 from public.split_partners(shift) p where p.id = partner) then
    raise exception 'that person can''t take this shift';
  end if;
  if exists (select 1 from public.shift_splits w where w.requester = me.id and w.shift_id = shift and w.status = 'pending') then
    raise exception 'you already asked someone, cancel that request first';
  end if;
  insert into public.shift_splits(shift_id, requester, partner, handover_at)
  values (shift, me.id, request_split.partner, handover) returning id into split;
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  values (request_split.partner, 'split_request',
          public.short_name(me.first_name, me.last_name) || ' wants to share a shift with you',
          concat_ws(', ', s.task, s.event), auth.uid());
  return split;
end $$;

create or replace function public.cancel_split(split uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.shift_splits set status = 'cancelled', decided_at = now()
   where id = split and requester = public.my_volunteer_id() and status = 'pending';
  if not found then raise exception 'this request is already closed'; end if;
end $$;

create or replace function public.answer_split(split uuid, accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id(); w public.shift_splits%rowtype; s public.shifts%rowtype;
begin
  select * into w from public.shift_splits where id = split for update;
  if w.id is null or w.partner is distinct from me then raise exception 'this request is not for you'; end if;
  if w.status <> 'pending' then raise exception 'this request is already closed'; end if;

  if accept then
    select * into s from public.shifts where id = w.shift_id for update;
    if not s.allow_split or not public.can_give_up(w.requester, s.id) or public.shares_spot(w.requester, s.id)
       or w.handover_at <= s.starts_at or w.handover_at >= s.ends_at then
      raise exception 'this shift can no longer be split';
    end if;
    if exists (select 1 from public.assignments where shift_id = s.id and volunteer_id = me) then
      raise exception 'you are already on that shift';
    end if;
    if not public.on_event(me, s.event_id) then raise exception 'an organizer has to let you join that event first'; end if;
    if public.old_enough(me, s.event_id) is not true then raise exception 'that event has an age limit'; end if;
    if public.overlapping_shift(me, s.id) then raise exception 'you already have a shift at that time'; end if;
    insert into public.assignments(shift_id, volunteer_id, split_with, covers_from)
    values (s.id, me, w.requester, w.handover_at);
    update public.assignments set covers_to = w.handover_at where shift_id = s.id and volunteer_id = w.requester;
    if not found then raise exception 'this shift can no longer be split'; end if;  -- they left a moment ago
    insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
    select s.coordinator_id, 'split', 'Two volunteers share a spot', coalesce(s.task, s.event), s.id, auth.uid()
     where s.coordinator_id is not null;
    insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at)
    select p, 'handover', 'Handover in 15 minutes', coalesce(s.task, s.event), s.id, w.handover_at - interval '15 minutes'
      from unnest(array[w.requester, me, s.coordinator_id]) p where p is not null;
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (auth.uid(), app_role(), 'split', 'assignments', w.requester,
            jsonb_build_object('shift_id', s.id, 'with', me, 'handover_at', w.handover_at));
  end if;

  update public.shift_splits set decided_at = now(), status = case when accept then 'accepted' else 'declined' end
   where id = split;
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  select w.requester, 'split', case when accept then 'Your split was accepted' else 'Your split was declined' end,
         coalesce(x.task, x.event), auth.uid() from public.shifts x where x.id = w.shift_id;
end $$;

-- Requests waiting on either side, and the spots I share now.
create or replace function public.my_splits()
returns table (id uuid, mine boolean, shared boolean, other text, handover_at timestamptz,
               shift_id uuid, event text, task text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select public.my_volunteer_id() as id)
  select w.id, w.requester = me.id, false, public.short_name(v.first_name, v.last_name), w.handover_at,
         s.id, s.event, coalesce(s.task, s.room), s.starts_at, s.ends_at
    from me, public.shift_splits w join public.shifts s on s.id = w.shift_id
    join public.volunteers v on v.id = case when w.requester = public.my_volunteer_id() then w.partner else w.requester end
   where w.status = 'pending' and me.id in (w.requester, w.partner) and public.can_give_up(w.requester, s.id)
  union all
  select null, a.volunteer_id = me.id, true, public.short_name(v.first_name, v.last_name), b.covers_from,
         s.id, s.event, coalesce(s.task, s.room), s.starts_at, s.ends_at
    from me, public.assignments a
    join public.assignments b on b.shift_id = a.shift_id and b.split_with = a.volunteer_id
    join public.shifts s on s.id = a.shift_id
    join public.volunteers v on v.id = case when a.volunteer_id = public.my_volunteer_id() then b.volunteer_id else a.volunteer_id end
   where me.id in (a.volunteer_id, b.volunteer_id) and s.ends_at > now()
$$;

-- When one of the two leaves, the other has the whole shift again.
create or replace function public.split_undone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare other uuid; handover timestamptz := coalesce(old.covers_from, old.covers_to);
begin
  update public.shift_splits set status = 'cancelled', decided_at = now()
   where shift_id = old.shift_id and requester = old.volunteer_id and status = 'pending';
  -- Gone already when the whole shift is being deleted.
  if not exists (select 1 from public.shifts where id = old.shift_id) then return null; end if;
  for other in
    update public.assignments a set split_with = null, covers_from = null, covers_to = null
     where a.shift_id = old.shift_id and (a.volunteer_id = old.split_with or a.split_with = old.volunteer_id
           -- erasing the first person has emptied split_with by now
           or (a.split_with is null and a.covers_from is not null))
    returning a.volunteer_id
  loop
    delete from public.notifications where shift_id = old.shift_id and kind = 'handover' and send_at > now()
       and volunteer_id in (other, old.volunteer_id);
    delete from public.notifications where id = (
      select n.id from public.notifications n join public.shifts s on s.id = n.shift_id and s.coordinator_id = n.volunteer_id
       where s.id = old.shift_id and n.kind = 'handover' and n.send_at > now()
         and n.send_at - (handover - interval '15 minutes') between interval '-1 second' and interval '1 second' limit 1);
    insert into public.notifications(volunteer_id, kind, title, body, shift_id)
    select other, 'split', 'Your split partner left, you have the whole shift again', coalesce(s.task, s.event), s.id
      from public.shifts s where s.id = old.shift_id and s.ends_at > now();
  end loop;
  return null;
end $$;
create trigger assignments_split_undone after delete on public.assignments
  for each row execute function public.split_undone();

-- Moving a shift keeps the handover at the same point of it.
create or replace function public.move_handover() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.starts_at is null or old.ends_at is null or old.ends_at <= old.starts_at or new.starts_at is null or new.ends_at is null then return null; end if;
  update public.assignments a
     set covers_from = new.starts_at + (a.covers_from - old.starts_at) * (extract(epoch from new.ends_at - new.starts_at) / extract(epoch from old.ends_at - old.starts_at))::float8,
         covers_to = new.starts_at + (a.covers_to - old.starts_at) * (extract(epoch from new.ends_at - new.starts_at) / extract(epoch from old.ends_at - old.starts_at))::float8
   where a.shift_id = new.id and (a.covers_from is not null or a.covers_to is not null);
  update public.shift_splits w
     set handover_at = new.starts_at + (w.handover_at - old.starts_at) * (extract(epoch from new.ends_at - new.starts_at) / extract(epoch from old.ends_at - old.starts_at))::float8
   where w.shift_id = new.id and w.status = 'pending';
  update public.notifications n
     set send_at = new.starts_at + (n.send_at + interval '15 minutes' - old.starts_at) * (extract(epoch from new.ends_at - new.starts_at) / extract(epoch from old.ends_at - old.starts_at))::float8 - interval '15 minutes'
   where n.shift_id = new.id and n.kind = 'handover' and n.pushed_at is null and n.send_at > now();
  return null;
end $$;
create trigger shifts_move_handover after update of starts_at, ends_at on public.shifts
  for each row when (old.starts_at is distinct from new.starts_at or old.ends_at is distinct from new.ends_at)
  execute function public.move_handover();

-- A shared spot can't be traded: half of it belongs to someone else. And a
-- swap is no way onto an event the organizer hasn't let you join.
create or replace function public.check_swap() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.shares_spot(new.requester, new.from_shift) then raise exception 'you share this shift, so it can''t be swapped'; end if;
  if not public.on_event(new.requester, (select event_id from public.shifts where id = new.to_shift)) then
    raise exception 'an organizer has to let you join that event first';
  end if;
  return new;
end $$;
create trigger shift_swaps_check before insert on public.shift_swaps
  for each row execute function public.check_swap();


-- =========================================================================
-- EXISTING FUNCTIONS THAT COUNT PEOPLE OR TIMES
-- =========================================================================
create or replace view public.shift_coverage with (security_invoker = true) as
select s.id as shift_id, s.event, s.room, s.task, s.starts_at, s.ends_at, s.min_headcount, s.max_headcount,
       n.taken as assigned_count,
       greatest(0, s.min_headcount - n.taken) as missing_count,
       case when n.taken < s.min_headcount then 'uncovered'
            when s.max_headcount is not null and n.taken >= s.max_headcount then 'full'
            else 'open' end as coverage_status
  from public.shifts s
  cross join lateral (select count(*) as taken from public.assignments a where a.shift_id = s.id and a.split_with is null) n;

do $$
declare
  r record; def text;
begin
  for r in select * from (values
    ('public.app_shifts(uuid)', '''min'', s.min_headcount,', '''taken'', public.spots_taken(s.id), ''min'', s.min_headcount,'),
    ('public.get_schedule_public(text)', 'from public.assignments a where a.shift_id = s.id)',
       'from public.assignments a where a.shift_id = s.id and a.split_with is null)'),
    ('public.get_event_summary_public()', 'select count(*) as assigned', 'select count(*) filter (where a.split_with is null) as assigned'),
    ('public.assign_volunteers(text)', 'where a.shift_id = s.id;', 'where a.shift_id = s.id and a.split_with is null;'),
    ('public.coordinator_check_in(text, uuid)', 's.starts_at + (app_late', 'coalesce(a.covers_from, s.starts_at) + (app_late'),
    ('public.offline_checkin_reconcile(jsonb)', 's_row.starts_at + (app_late',
       'coalesce((select a.covers_from from public.assignments a where a.shift_id = shift and a.volunteer_id = vid), s_row.starts_at) + (app_late'),
    ('public.answer_swap(uuid, boolean)', 'if not public.can_give_up(w.requester, w.from_shift)',
       'if not public.on_event(me, (select event_id from public.shifts where id = w.from_shift)) then
      raise exception ''an organizer has to let you join that event first'';
    end if;
    if public.shares_spot(me, w.to_shift) or public.shares_spot(w.requester, w.from_shift) or not public.can_give_up(w.requester, w.from_shift)'),
    ('public.swap_partners(uuid)', 'and public.can_give_up(v.id, shift)', 'and public.can_give_up(v.id, shift) and not public.shares_spot(v.id, shift)'),
    ('public.export_my_data()', '''exported_at'', now()',
       '''exported_at'', now(), ''settings'', public.my_settings(),
        ''friends'', (select coalesce(jsonb_agg(jsonb_build_object(''name'', f.name, ''status'', f.status)), ''[]''::jsonb) from public.my_friends() f),
        ''splits'', (select coalesce(jsonb_agg(to_jsonb(w)), ''[]''::jsonb) from public.shift_splits w where me in (w.requester, w.partner)),
        ''join_requests'', (select coalesce(jsonb_agg(to_jsonb(j) - ''reviewed_by''), ''[]''::jsonb) from public.join_requests j where j.volunteer_id = me),
        ''push_devices'', (select count(*) from public.push_subscriptions p where p.volunteer_id = me)')
  ) x(fn, old, new) loop
    def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.old in def) = 0 then raise exception '% changed', r.fn; end if;
    execute replace(def, r.old, r.new);
  end loop;
end $$;


-- =========================================================================
-- NOTICES THE SETTINGS SCREENS PROMISE
-- =========================================================================
create or replace function public.staff_ids(roles text[]) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select v.id from auth.users u join public.volunteers v on v.auth_user_id = u.id
   where u.raw_app_meta_data ->> 'role' = any(roles) and v.deleted_at is null
$$;

create or replace function public.notify_access_request() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.notifications(volunteer_id, kind, title, body, created_by)
  select id, 'access', 'New access request: ' || left(new.full_name, 80), new.role, new.user_id
    from public.staff_ids(case new.role when 'organizer' then array['admin'] else array['organizer', 'admin'] end) id;
  return null;
end $$;
create trigger access_requests_notify after insert on public.access_requests
  for each row execute function public.notify_access_request();

create or replace function public.notify_message() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare who text; sender uuid;
begin
  select public.short_name(first_name, last_name), auth_user_id into who, sender from public.volunteers where id = new.sender_id;
  -- One notice per burst. The text stays in the chat, off the lock screen.
  if not exists (select 1 from public.notifications where volunteer_id = new.recipient_id and kind = 'message'
                    and created_by = sender and created_at > now() - interval '5 minutes') then
    insert into public.notifications(volunteer_id, kind, title, created_by)
    values (new.recipient_id, 'message', 'New message from ' || who, sender);
  end if;
  return null;
end $$;
create trigger messages_notify after insert on public.messages
  for each row execute function public.notify_message();

create or replace function public.notify_coordinator() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.coordinator_id is null or (tg_op = 'UPDATE' and new.coordinator_id is not distinct from old.coordinator_id)
     or new.ends_at < now() then return null; end if;
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, created_by)
  values (new.coordinator_id, 'coordinating', 'You run a shift: ' || new.event, coalesce(new.task, new.room), new.id, auth.uid());
  return null;
end $$;
create trigger shifts_notify_coordinator after insert or update of coordinator_id on public.shifts
  for each row execute function public.notify_coordinator();

-- Hourly. Coordinators get the day-before reminder too, and organizers hear
-- once about a published shift that is short of people two days ahead.
create or replace function public.queue_shift_reminders() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  insert into public.notifications(volunteer_id, kind, title, body, shift_id, send_at)
  select p.volunteer_id, 'reminder', 'Shift tomorrow: ' || s.event,
         coalesce(s.task || ' at ' || s.room, s.task, s.room), s.id, s.starts_at - interval '24 hours'
    from public.shifts s
    join lateral (select a.volunteer_id from public.assignments a where a.shift_id = s.id and a.status = 'planned'
                  union select s.coordinator_id where s.coordinator_id is not null) p on true
   where s.starts_at > now() and s.starts_at - interval '24 hours' > now() - interval '10 minutes'
     and not exists (select 1 from public.notifications x
                      where x.volunteer_id = p.volunteer_id and x.shift_id = s.id and x.kind = 'reminder');
  get diagnostics n = row_count;

  insert into public.notifications(volunteer_id, kind, title, body, shift_id)
  select o, 'understaffed', 'Not enough people: ' || s.event,
         concat_ws(' · ', coalesce(s.task, s.room), public.spots_taken(s.id) || '/' || s.min_headcount), s.id
    from public.shifts s join public.events e on e.id = s.event_id and e.published_at is not null,
         public.staff_ids(array['organizer']) o
   where s.starts_at between now() and now() + interval '48 hours' and public.spots_taken(s.id) < s.min_headcount
     and not exists (select 1 from public.notifications x
                      where x.volunteer_id = o and x.shift_id = s.id and x.kind = 'understaffed');
  return n;
end $$;


-- =========================================================================
-- UPLOADS IN PARTS
-- =========================================================================
-- Vercel refuses request bodies over 4.5 MB, so a larger file arrives in
-- pieces. They hold personal data: deleted after the import, or within a day.
create table public.upload_parts (
  upload uuid not null,
  part int not null check (part between 0 and 9),
  owner uuid not null references auth.users(id) on delete cascade,
  data bytea not null check (length(data) between 1 and 4194304),
  created_at timestamptz not null default now(),
  primary key (upload, part)
);
create index on public.upload_parts (owner);
alter table public.upload_parts enable row level security;
create policy upload_parts_own on public.upload_parts
  for all using (owner = auth.uid() and app_role_is_at_least('organizer'))
  with check (owner = auth.uid() and app_role_is_at_least('organizer'));
grant select, insert, update, delete on public.upload_parts to authenticated;

create or replace function public.upload_quota() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.owner::text));
  if (select coalesce(sum(length(data)), 0) from public.upload_parts
       where owner = new.owner and (upload, part) <> (new.upload, new.part)) + length(new.data) > 62914560 then
    raise exception 'too many files waiting, finish or cancel an import first';
  end if;
  return new;
end $$;
create trigger upload_parts_quota before insert or update on public.upload_parts
  for each row execute function public.upload_quota();


-- =========================================================================
-- ACCOUNTS WITHOUT A CONFIRMED EMAIL
-- =========================================================================
-- With email confirmation off, anyone can sign up with anyone's address.
-- auth.users marks such emails as confirmed, but no letter was ever sent. An
-- imported record (name, phone, shifts) must not go to them automatically.
-- An imported person gets one letter with a personal sign-up link. Only the
-- hash of the link's token is kept.
create table public.account_invites (
  volunteer_id uuid primary key references public.volunteers(id) on delete cascade,
  token_hash text unique,
  queued_at timestamptz not null default now(),
  tries int not null default 0,
  taken_at timestamptz,  -- being sent, or failed: left alone for ten minutes
  sent_at timestamptz
);
create index on public.account_invites (queued_at) where sent_at is null;
alter table public.account_invites enable row level security;  -- functions only

create or replace function public.queue_account_invites(keys text[]) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  -- Decrypted once per person, not once per person and account.
  with im as materialized (
    select v.id, lower(app_pii_decrypt(v.email_enc)) as mail from public.volunteers v
     where v.dedupe_key = any(keys) and v.auth_user_id is null and v.deleted_at is null and v.email_enc is not null)
  insert into public.account_invites as i (volunteer_id)
  select im.id from im where not exists (select 1 from auth.users u where lower(u.email) = im.mail)
  -- importing again retries letters that were given up on
  on conflict (volunteer_id) do update set queued_at = now(), tries = 0, taken_at = null
     where i.sent_at is null and (i.tries >= 3 or i.queued_at < now() - interval '7 days');
  get diagnostics n = row_count;
  return n;
end $$;

-- Server only.
create or replace function public.take_invite_batch() returns table (volunteer_id uuid, first_name text, email text)
language sql security definer set search_path = public, pg_temp as $$
  with due as (
    select i.volunteer_id from public.account_invites i join public.volunteers v on v.id = i.volunteer_id
     where i.sent_at is null and i.tries < 3 and i.queued_at > now() - interval '7 days'
       and (i.taken_at is null or i.taken_at < now() - interval '10 minutes')
       and v.auth_user_id is null and v.deleted_at is null and v.email_enc is not null
     order by i.queued_at limit 30 for update of i skip locked
  ), taken as (
    update public.account_invites i set tries = i.tries + 1, taken_at = now() from due where i.volunteer_id = due.volunteer_id returning i.volunteer_id
  )
  select v.id, v.first_name, app_pii_decrypt(v.email_enc) from taken t join public.volunteers v on v.id = t.volunteer_id
$$;

create or replace function public.invite_holder(token text) returns uuid
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select i.volunteer_id from public.account_invites i join public.volunteers v on v.id = i.volunteer_id
   where i.token_hash = encode(extensions.digest(token, 'sha256'), 'hex') and i.queued_at > now() - interval '60 days'
     and v.auth_user_id is null and v.deleted_at is null
$$;

-- What the sign-up page fills in. Whoever has the token got the letter.
create or replace function public.read_invite(token text) returns table (email text, name text)
language sql stable security definer set search_path = public, pg_temp as $$
  select app_pii_decrypt(v.email_enc), concat_ws(' ', v.first_name, v.last_name)
    from public.volunteers v where v.id = public.invite_holder(token)
$$;
revoke execute on function public.read_invite(text) from public;
grant execute on function public.read_invite(text) to anon, authenticated;

-- The letter proves the address it went to. When an import corrects the
-- address, the old link is dead and a new letter is queued.
create or replace function public.invite_outdated() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.account_invites where volunteer_id = new.id)
     and lower(app_pii_decrypt(old.email_enc)) is distinct from lower(app_pii_decrypt(new.email_enc)) then
    delete from public.account_invites where volunteer_id = new.id;
  end if;
  return null;
end $$;
create trigger volunteers_invite_outdated after update of email_enc on public.volunteers
  for each row execute function public.invite_outdated();

-- Sign-ups still waiting for confirmation: with confirmation off, signing up
-- again confirms them without the letter being opened, so that letter must not
-- count as proof.
update auth.users set confirmation_sent_at = null where email_confirmed_at is null and confirmation_sent_at is not null;

create or replace function public.email_was_proven(account uuid) returns boolean
language sql stable security definer set search_path = public, auth, pg_temp as $$
  select exists (select 1 from auth.users u where u.id = account
                  and u.email_confirmed_at is not null and u.confirmation_sent_at is not null)
$$;

do $$
declare def text := pg_get_functiondef('public.ensure_my_account()'::regprocedure);
begin
  if position('where auth_user_id is null and deleted_at is null' in def) = 0 then raise exception 'ensure_my_account changed'; end if;
  execute replace(def, 'where auth_user_id is null and deleted_at is null',
    'where (public.email_was_proven(u.id) or id = public.invite_holder(meta ->> ''invite''))
       and auth_user_id is null and deleted_at is null');
end $$;

-- Sign-ups whose email matches an imported record. An organizer, who knows
-- the people, decides whether they are the same person.
create or replace function public.import_matches()
returns table (imported uuid, imported_name text, account uuid, account_name text, email text, signed_up timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app_role_is_at_least('organizer') then raise exception 'organizer only'; end if;
  return query
  with im as materialized (select v.id, v.first_name, v.last_name, lower(app_pii_decrypt(v.email_enc)) as mail
                             from public.volunteers v
                            where v.auth_user_id is null and v.deleted_at is null and v.email_enc is not null)
  select im.id, concat_ws(' ', im.first_name, im.last_name), a.id, concat_ws(' ', a.first_name, a.last_name), im.mail, a.created_at
    from im join auth.users u on lower(u.email) = im.mail
    join public.volunteers a on a.auth_user_id = u.id and a.deleted_at is null
   where a.dedupe_key like 'auth:%'
   order by 2;
end $$;

-- For re-imports: who has which email already. Leaves out accounts that only
-- claim an address, or a file could write someone's phone into their record.
create or replace function public.known_emails() returns table (email text, dedupe_key text)
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(app_pii_decrypt(v.email_enc)), v.dedupe_key from public.volunteers v
   where app_role_is_at_least('organizer') and v.email_enc is not null and v.deleted_at is null
     and (v.dedupe_key not like 'auth:%' or public.email_was_proven(v.auth_user_id))
$$;

create or replace function public.link_import(imported uuid, account uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare who uuid;
begin
  if not exists (select 1 from public.import_matches() m where m.imported = link_import.imported and m.account = link_import.account) then
    raise exception 'these two records don''t match any more';
  end if;
  select auth_user_id into who from public.volunteers where id = account for update;
  if who is null then raise exception 'these two records don''t match any more'; end if;
  -- The imported record stays; everything the account did moves onto it.
  -- On the same shift twice: attendance wins, otherwise the account's row.
  delete from public.assignments a where a.volunteer_id = account and a.checked_in_at is null
     and exists (select 1 from public.assignments b where b.shift_id = a.shift_id and b.volunteer_id = imported and b.checked_in_at is not null);
  delete from public.assignments a where a.volunteer_id = imported
     and exists (select 1 from public.assignments b where b.shift_id = a.shift_id and b.volunteer_id = account);
  update public.assignments set volunteer_id = imported where volunteer_id = account;
  update public.assignments set split_with = imported where split_with = account;
  update public.shift_splits set requester = imported where requester = account;
  update public.shift_splits set partner = imported where partner = account;
  update public.shift_swaps set requester = imported where requester = account;
  update public.shift_swaps set partner = imported where partner = account;
  update public.friendships set requester = imported where requester = account;
  update public.friendships set recipient = imported where recipient = account;
  delete from public.join_requests a where a.volunteer_id = imported
     and exists (select 1 from public.join_requests b where b.shift_id = a.shift_id and b.volunteer_id = account);
  update public.join_requests set volunteer_id = imported where volunteer_id = account;
  update public.push_subscriptions set volunteer_id = imported where volunteer_id = account;
  update public.notifications set volunteer_id = imported where volunteer_id = account;
  update public.messages set sender_id = imported where sender_id = account;
  update public.messages set recipient_id = imported where recipient_id = account;
  update public.shifts set coordinator_id = imported where coordinator_id = account;
  update public.volunteers v set lang = a.lang, notify_off = a.notify_off, share_events = a.share_events,
         phone_e164_enc = coalesce(v.phone_e164_enc, a.phone_e164_enc), age_enc = coalesce(v.age_enc, a.age_enc),
         availability = case when v.availability = '[]'::jsonb then a.availability else v.availability end
    from public.volunteers a where v.id = imported and a.id = account;
  delete from public.volunteers where id = account;
  update public.volunteers set auth_user_id = who where id = imported;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'link_import', 'volunteers', imported, jsonb_build_object('account', who));
end $$;


-- =========================================================================
-- REAL MAP
-- =========================================================================
-- map_x and map_y were percentages on a drawing. Events without coordinates
-- show their address, not a made-up place.
alter table public.events
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180);


-- =========================================================================
-- CLEANING UP
-- =========================================================================
-- Erasing a person, by themselves or by the retention sweep, takes these along.
create or replace function public.forget_contacts() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.assignments a using public.shifts s
   where s.id = a.shift_id and a.volunteer_id = new.id and a.checked_in_at is null and s.starts_at > now();
  delete from public.friendships where new.id in (requester, recipient);
  delete from public.friend_tries where volunteer_id = new.id;
  delete from public.push_subscriptions where volunteer_id = new.id;
  delete from public.join_requests where volunteer_id = new.id;
  delete from public.account_invites where volunteer_id = new.id;
  delete from public.shift_splits where new.id in (requester, partner) and status = 'pending';
  return null;
end $$;
create trigger volunteers_forget_contacts after update of deleted_at on public.volunteers
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.forget_contacts();

select cron.schedule('kick_push', '* * * * *', $$ select public.kick_push() $$);
select cron.schedule('clean_up', '23 * * * *', $$
  delete from public.upload_parts where created_at < now() - interval '1 day';
  delete from public.friend_tries where created_at < now() - interval '30 days';
$$);
select cron.schedule('clean_up_log', '43 * * * *', $$
  delete from cron.job_run_details where end_time < now() - interval '3 days';
$$);


-- =========================================================================
-- GRANTS
-- =========================================================================
do $$
declare f text;
begin
  -- Server and internal use only.
  foreach f in array array[
    'notification_muted()', 'take_push_batch()', 'kick_push()', 'are_friends(uuid, uuid)', 'shares_spot(uuid, uuid)',
    'split_undone()', 'move_handover()', 'check_swap()', 'on_event(uuid, uuid)', 'staff_ids(text[])', 'notify_access_request()',
    'notify_message()', 'notify_coordinator()', 'upload_quota()', 'email_was_proven(uuid)', 'forget_contacts()',
    'spots_taken(uuid)', 'queue_shift_reminders()', 'take_invite_batch()', 'invite_holder(text)', 'invite_outdated()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'my_settings()', 'update_my_settings(text, text[], boolean)', 'save_push(text, text, text)', 'remove_push(text)',
    'request_friend(text)', 'answer_friend(uuid, boolean)', 'remove_friend(uuid)', 'my_friends()', 'events_with_friends()', 'queue_account_invites(text[])',
    'register_for_shift(uuid)', 'my_join_requests()', 'cancel_join(uuid)', 'waiting_joins()', 'review_join(uuid, boolean)',
    'split_partners(uuid)', 'request_split(uuid, uuid, timestamptz)', 'cancel_split(uuid)',
    'answer_split(uuid, boolean)', 'my_splits()', 'import_matches()', 'known_emails()', 'link_import(uuid, uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;


-- =========================================================================
-- ATTENDANCE BY HAND, for when a pass can't be scanned
-- =========================================================================
create function public.mark_by_hand(volunteer uuid, shift uuid, mark text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.assignments%rowtype; s public.shifts%rowtype;
begin
  if not public.can_manage_shift(shift) then raise exception 'you do not run this shift'; end if;
  select * into s from public.shifts where id = shift;
  select * into a from public.assignments where shift_id = shift and volunteer_id = volunteer for update;
  if not found then raise exception 'this volunteer is not on this shift'; end if;
  if mark = 'in' then
    if a.checked_in_at is null then
      update public.assignments set checked_in_at = now(), checked_out_at = null,
             status = case when now() > s.starts_at + (app_late_threshold() || ' minutes')::interval
                           then 'late' else 'present' end::public.assignment_status
       where shift_id = shift and volunteer_id = volunteer;
    end if;
  elsif mark = 'out' then
    if a.checked_in_at is null then raise exception 'this volunteer has not checked in to this shift'; end if;
    update public.assignments set checked_out_at = coalesce(checked_out_at, now())
     where shift_id = shift and volunteer_id = volunteer;
  elsif mark = 'absent' then
    if a.checked_in_at is not null then raise exception 'this volunteer is already checked in'; end if;
    update public.assignments set status = 'absent' where shift_id = shift and volunteer_id = volunteer;
  elsif mark = 'undo' then
    -- One step back: the check-out first, then the arrival or the absence.
    if a.checked_out_at is not null then
      update public.assignments set checked_out_at = null where shift_id = shift and volunteer_id = volunteer;
    else
      update public.assignments set checked_in_at = null, status = 'planned'
       where shift_id = shift and volunteer_id = volunteer;
    end if;
  else raise exception 'unknown mark';
  end if;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'mark_by_hand', 'assignments', volunteer,
          jsonb_build_object('shift_id', shift, 'mark', mark));
end $$;
revoke execute on function public.mark_by_hand(uuid, uuid, text) from public, anon;
grant execute on function public.mark_by_hand(uuid, uuid, text) to authenticated;
