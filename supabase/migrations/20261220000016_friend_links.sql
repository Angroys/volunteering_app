-- A personal link that makes friends, also with people who have no account yet.

-- The token itself is kept, not a hash: the friends page shows the same link
-- again on every visit. The table can only be reached through the functions below.
create table public.friend_links (
  volunteer_id uuid primary key references sealed.volunteers(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.friend_links enable row level security;  -- functions only
revoke all on public.friend_links from public, anon, authenticated;

create function public.new_friend_token() returns text
language sql volatile set search_path = public, extensions, pg_temp as $$
  select translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_')
$$;

create function public.my_friend_link() returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id(); link text;
begin
  if me is null then raise exception 'no volunteer record'; end if;
  insert into public.friend_links(volunteer_id, token) values (me, public.new_friend_token())
  on conflict (volunteer_id) do nothing;
  select l.token into link from public.friend_links l where l.volunteer_id = me;
  return link;
end $$;

-- The old link stops working.
create function public.replace_friend_link() returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := public.my_volunteer_id(); link text;
begin
  if me is null then raise exception 'no volunteer record'; end if;
  insert into public.friend_links as l (volunteer_id, token) values (me, public.new_friend_token())
  on conflict (volunteer_id) do update set token = excluded.token, created_at = now()
  returning l.token into link;
  return link;
end $$;

-- The short name and nothing else. Null when the link doesn't work.
create function public.read_friend_link(token text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select public.short_name(v.first_name, v.last_name)
    from public.friend_links l join public.volunteers v on v.id = l.volunteer_id
   where l.token = read_friend_link.token and v.auth_user_id is not null and v.deleted_at is null
$$;

-- Sharing the link is the inviter's yes and opening it is mine, so both are
-- friends at once, whatever was asked or declined before. Returns the
-- inviter's short name, null when the link doesn't work.
create function public.accept_friend_link(token text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.volunteers%rowtype; them public.volunteers%rowtype; changed int;
begin
  select * into me from public.volunteers where id = public.my_volunteer_id();
  if me.id is null then raise exception 'no volunteer record'; end if;
  select v.* into them from public.friend_links l join public.volunteers v on v.id = l.volunteer_id
   where l.token = accept_friend_link.token and v.auth_user_id is not null and v.deleted_at is null;
  if them.id is null then return null; end if;
  if them.id = me.id then raise exception 'this is your own link, send it to a friend'; end if;

  insert into public.friendships as f (requester, recipient, status) values (them.id, me.id, 'accepted')
  on conflict ((least(requester, recipient)), (greatest(requester, recipient)))
  do update set status = 'accepted' where f.status <> 'accepted';
  get diagnostics changed = row_count;
  if changed > 0 then  -- opening the link again tells nobody anything new
    insert into public.notifications(volunteer_id, kind, title, created_by)
    values (them.id, 'friend', public.short_name(me.first_name, me.last_name) || ' accepted your friend request', auth.uid());
  end if;
  return public.short_name(them.first_name, them.last_name);
end $$;

-- Erasing a person takes the link along. Linking an import keeps it working.
do $$
declare r record; def text;
begin
  for r in select * from (values
    ('public.forget_contacts()', 'delete from public.friend_tries where volunteer_id = new.id;',
       'delete from public.friend_tries where volunteer_id = new.id;
  delete from public.friend_links where volunteer_id = new.id;'),
    ('public.link_import(uuid, uuid)', 'update public.friendships set recipient = imported where recipient = account;',
       'update public.friendships set recipient = imported where recipient = account;
  update public.friend_links set volunteer_id = imported where volunteer_id = account;')
  ) x(fn, old, new) loop
    def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.old in def) = 0 then raise exception '% changed', r.fn; end if;
    execute replace(def, r.old, r.new);
  end loop;
end $$;

revoke execute on function public.new_friend_token() from public, anon, authenticated;
revoke execute on function public.my_friend_link(), public.replace_friend_link(), public.accept_friend_link(text) from public, anon;
grant execute on function public.my_friend_link(), public.replace_friend_link(), public.accept_friend_link(text) to authenticated;
revoke execute on function public.read_friend_link(text) from public;
grant execute on function public.read_friend_link(text) to anon, authenticated;
