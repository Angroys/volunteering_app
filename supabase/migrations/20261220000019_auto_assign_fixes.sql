-- Automatic assignment filled shifts that had already started, and gave shifts
-- to organizers and coordinators, whom the manual list leaves out.
do $$
declare
  def text := pg_get_functiondef('public.assign_volunteers(text)'::regprocedure);
  r text[];
begin
  foreach r slice 1 in array array[
    ['       and starts_at is not null', '       and starts_at > now()'],
    ['       where vv.deleted_at is null and vv.consent_given_at is not null;',
     '       where vv.deleted_at is null and vv.consent_given_at is not null
         and not exists (select 1 from public.staff_volunteers() sv where sv.id = vv.id);'],
    -- People from one import share created_at, so the preview and the real run could differ.
    ['                vv.created_at asc', '                vv.created_at asc, vv.id']
  ] loop
    if position(r[1] in def) = 0 then raise exception 'assign_volunteers does not look as expected'; end if;
    def := replace(def, r[1], r[2]);
  end loop;
  execute def;
end $$;
