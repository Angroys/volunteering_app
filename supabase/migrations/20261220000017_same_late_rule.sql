-- Two ways of marking someone by hand gave different answers: a pass scan
-- checked the clock, this one saved whatever was sent. An arrival after the
-- limit is now late here too. Someone already checked in keeps their status.
do $$
declare def text := pg_get_functiondef('public.mark_attendance(uuid, uuid, public.assignment_status)'::regprocedure);
begin
  if position('  insert into public.assignments(shift_id, volunteer_id, status)' in def) = 0 then
    raise exception 'mark_attendance does not look as expected';
  end if;
  execute replace(def, '  insert into public.assignments(shift_id, volunteer_id, status)',
$new$  if new_status in ('present', 'late') then
    select a.status into new_status from public.assignments a
     where a.shift_id = shift and a.volunteer_id = volunteer and a.checked_in_at is not null and a.status in ('present', 'late');
    if not found then
      new_status := case when now() > s_row.starts_at + (app_late_threshold() || ' minutes')::interval
                         then 'late' else 'present' end::public.assignment_status;
    end if;
  end if;

  insert into public.assignments(shift_id, volunteer_id, status)$new$);
end $$;
