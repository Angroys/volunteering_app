-- More photos for an event, next to its cover. app_schedule() returns whole
-- event rows, so the app gets them without another change.
alter table public.events
  add column photos text[] not null default '{}' check (cardinality(photos) <= 8);
