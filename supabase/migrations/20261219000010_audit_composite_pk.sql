-- The audit trigger used NEW.id directly, which blows up on assignments
-- (composite primary key, no id column). Read the id via jsonb so the same
-- trigger works for every table — pk or composite pk, the id just comes
-- back as NULL when there isn't one.

create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  actor uuid := nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub','')::uuid;
  role_ text := app_role();
  diff jsonb;
  tid uuid;
begin
  if (tg_op = 'DELETE') then
    diff := jsonb_build_object('old', to_jsonb(old));
    tid := nullif(to_jsonb(old) ->> 'id', '')::uuid;
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (actor, role_, 'delete', tg_table_name, tid, diff);
    return old;
  elsif (tg_op = 'UPDATE') then
    diff := jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new));
    tid := nullif(to_jsonb(new) ->> 'id', '')::uuid;
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (actor, role_, 'update', tg_table_name, tid, diff);
    return new;
  else
    diff := jsonb_build_object('new', to_jsonb(new));
    tid := nullif(to_jsonb(new) ->> 'id', '')::uuid;
    insert into public.audit_log(actor_id, actor_role, action, target_table, target_id, diff)
    values (actor, role_, 'insert', tg_table_name, tid, diff);
    return new;
  end if;
end $$;
