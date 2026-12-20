-- The coordinator's word counts: marked present by hand is present, whatever
-- the time. Only checking in with the QR pass sets "late" by itself.
do $$
declare
  def text := pg_get_functiondef('public.mark_attendance(uuid, uuid, public.assignment_status)'::regprocedure);
  a int := position('  if new_status in (''present'', ''late'') then' in def);
  b int := position('  insert into public.assignments(shift_id, volunteer_id, status)' in def);
  late constant text := 'case when now() > s.starts_at + (app_late_threshold() || '' minutes'')::interval
                           then ''late'' else ''present'' end::public.assignment_status';
begin
  if a = 0 or b < a then raise exception 'mark_attendance does not look as expected'; end if;
  execute left(def, a - 1) || substr(def, b);

  def := pg_get_functiondef('public.mark_by_hand(uuid, uuid, text)'::regprocedure);
  if position(late in def) = 0 then raise exception 'mark_by_hand does not look as expected'; end if;
  execute replace(def, late, '''present''');
end $$;
