-- Four-role hierarchy: admin > organizer > coordinator > volunteer.
-- Default on signup is 'volunteer'. Admin is granted via the CLI
-- (backend/app/auth/promote_cli.py), which hits auth.admin.updateUserById.
-- Admin promotes to coordinator; organizer is reserved for event owners the
-- admin designates.

-- Hierarchy helper
create or replace function app_role_is_at_least(needed text) returns boolean
language sql stable as $$
  with r as (select app_role() as me)
  select case
    when (select me from r) = 'admin'                                             then true
    when needed in ('organizer', 'coordinator', 'volunteer')
         and (select me from r) = 'organizer'                                     then true
    when needed in ('coordinator', 'volunteer')
         and (select me from r) = 'coordinator'                                   then true
    when needed = 'volunteer'
         and (select me from r) in ('admin', 'organizer', 'coordinator', 'volunteer') then true
    else false
  end
$$;


-- Default signup trigger: new auth.users rows get app_metadata.role = 'volunteer'.
-- (Supabase lets us hook on auth.users via a SECURITY DEFINER function.)
create or replace function public.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = auth, public, pg_temp as $$
begin
  if coalesce((new.raw_app_meta_data ->> 'role'), '') = '' then
    update auth.users
       set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                              || jsonb_build_object('role', 'volunteer')
     where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists trg_on_auth_user_created on auth.users;
create trigger trg_on_auth_user_created
  after insert on auth.users
  for each row execute function public.on_auth_user_created();


-- Admin-only RPC to change a user's role. Volunteer → coordinator is the
-- normal path; admin itself is intentionally not reachable here (CLI only).
create or replace function public.grant_role(target_user uuid, new_role text)
returns void language plpgsql security definer set search_path = auth, public, pg_temp as $$
begin
  if app_role() <> 'admin' then
    raise exception 'admin only';
  end if;
  if new_role not in ('organizer', 'coordinator', 'volunteer') then
    raise exception 'grant_role refuses role %', new_role;
  end if;
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                            || jsonb_build_object('role', new_role)
   where id = target_user;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), 'admin', 'grant_role', 'auth.users', target_user,
          jsonb_build_object('new_role', new_role));
end $$;


-- Rewrite the existing policies and views to respect the hierarchy.
-- (Drop and recreate the few that hardcoded 'organizer'.)
drop policy if exists vol_organizer_all on public.volunteers;
create policy vol_organizer_all on public.volunteers
  for all using (app_role_is_at_least('organizer'))
  with check (app_role_is_at_least('organizer'));

drop policy if exists shifts_organizer_write on public.shifts;
create policy shifts_organizer_write on public.shifts
  for all using (app_role_is_at_least('organizer'))
  with check (app_role_is_at_least('organizer'));

drop policy if exists assign_organizer_all on public.assignments;
create policy assign_organizer_all on public.assignments
  for all using (app_role_is_at_least('organizer'))
  with check (app_role_is_at_least('organizer'));

drop policy if exists audit_organizer_read on public.audit_log;
create policy audit_admin_read on public.audit_log
  for select using (app_role_is_at_least('organizer'));

-- Admin can hard-delete via erase_volunteer too
create or replace function public.erase_volunteer(target uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not app_role_is_at_least('organizer') then
    raise exception 'organizer or admin only';
  end if;
  delete from public.volunteers where id = target;
  insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
  values (auth.uid(), app_role(), 'erase_hard', 'volunteers', target,
          jsonb_build_object('purpose', 'art.17 hard erasure'));
end $$;
