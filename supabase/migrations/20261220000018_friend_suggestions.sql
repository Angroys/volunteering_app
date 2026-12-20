-- People to add as friends: they were on the same events as me. Their short
-- name is on the schedule already. Whoever hides their events isn't suggested,
-- and neither is anyone already asked, added or declined.
create function public.friend_suggestions()
returns table (id uuid, name text, same_shifts int, event text, mutual int)
language sql stable security definer set search_path = public, pg_temp as $$
  with me as (select public.my_volunteer_id() as id),
  mine as (select a.shift_id, s.event_id from me join public.assignments a on a.volunteer_id = me.id
             join public.shifts s on s.id = a.shift_id where public.event_visible(s.event_id)),
  met as (select b.volunteer_id, count(distinct b.shift_id) filter (where b.shift_id in (select shift_id from mine))::int as together,
                 (array_agg(o.event order by o.starts_at desc))[1] as event
            from public.assignments b join public.shifts o on o.id = b.shift_id
           where o.event_id in (select event_id from mine) and b.volunteer_id <> (select me.id from me)
           group by b.volunteer_id),
  pals as (select case when f.requester = me.id then f.recipient else f.requester end as id
             from public.friendships f, me where f.status = 'accepted' and me.id in (f.requester, f.recipient)),
  best as (select v.id, met.together, met.event,
                  (select count(*) from public.friendships f where f.status = 'accepted'
                     and ((f.requester = v.id and f.recipient in (select p.id from pals p))
                       or (f.recipient = v.id and f.requester in (select p.id from pals p))))::int as mutual
             from met join public.volunteers v on v.id = met.volunteer_id, me
            where v.auth_user_id is not null and v.deleted_at is null and v.share_events
              and not exists (select 1 from public.friendships f
                               where (f.requester = me.id and f.recipient = v.id) or (f.requester = v.id and f.recipient = me.id))
            order by met.together desc, 4 desc, v.id limit 20)
  select best.id, public.short_name(v.first_name, v.last_name), best.together, best.event, best.mutual
    from best join public.volunteers v on v.id = best.id
   order by best.together desc, best.mutual desc, 2
$$;
revoke execute on function public.friend_suggestions() from public, anon;
grant execute on function public.friend_suggestions() to authenticated;

-- Two people can share a name, so a suggestion is asked by its id.
do $$
declare def text := pg_get_functiondef('public.request_friend(text)'::regprocedure);
begin
  if position('  if position(''@'' in q) > 0 then' in def) = 0 then raise exception 'request_friend does not look as expected'; end if;
  execute replace(def, '  if position(''@'' in q) > 0 then',
$new$  if q ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    select x.id into them from public.friend_suggestions() x where x.id = q::uuid;
    if them is null then raise exception 'this suggestion is no longer available'; end if;
  elsif position('@' in q) > 0 then$new$);
end $$;
