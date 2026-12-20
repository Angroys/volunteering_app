# supabase

Migrations for the volunteering app. Three tables (`volunteers`, `shifts`,
`assignments`), column-encrypted PII via `pgcrypto` keyed from Supabase
Vault, RLS policies for the three roles, GDPR primitives.

## One-time setup

```bash
# 1. Link to the project
supabase link --project-ref <PROJECT_REF>

# 2. Create the Vault secret that holds the PII master key.
#    Generate 32 random bytes, base64 them, store in Vault under name 'pii_master'.
PII_KEY=$(python3 -c "import secrets, base64; print(base64.b64encode(secrets.token_bytes(32)).decode())")
supabase secrets set --env-file <(printf 'PII_KEY=%s\n' "$PII_KEY")
# (Or create it from the dashboard: Settings → Vault → New secret, name 'pii_master'.)

# 3. Push the migrations
supabase db push
```

## Roles

Four roles, hierarchy `admin > organizer > coordinator > volunteer`.
`app_metadata.role` on the JWT carries the value.

- **volunteer** — default on signup. An `auth.users` insert trigger
  stamps the role on every new user.
- **coordinator** — requested at sign-up, approved by an organizer; or the CLI.
- **organizer** — requested at sign-up, approved by an admin; or the CLI.
- **admin** — only reachable from the CLI; requires email verification
  and TOTP MFA on sign-in (enforced in `app.auth.jwt_verify`).

Promote and inspect:

```bash
# bootstrap: no admin exists yet. Sign up with the dashboard, then from the
# shell (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in env):
python -m app.auth.promote_cli grant max@example.com admin

# later:
python -m app.auth.promote_cli grant alice@example.com coordinator
python -m app.auth.promote_cli list
python -m app.auth.promote_cli revoke alice@example.com
```

## RLS at a glance

- `volunteers`
  - organizer: full access
  - coordinator: no table access; uses `volunteers_coordinator` for their own team
  - self: read own row
- `shifts`
  - any signed-in user: read
  - organizer: full write
  - coordinator: update own shifts
- `assignments`
  - volunteer: read own
  - coordinator: read/update own shift's assignments
  - organizer: full

## Views (what the API serves)

- `volunteers_organizer` — full plaintext
- `volunteers_coordinator` — own team only; name, phone, availability; no email/age
- `volunteers_self` — self-serve
- `schedule_public` — first-name + last-initial only

## GDPR functions

- `export_my_data()` — Art. 15 subject access
- `erase_my_data()` — Art. 17 soft-erasure (PII blanked, row kept for audit)
- `erase_volunteer(uuid)` — organizer-only hard delete
- `gdpr_retention_sweep()` — scheduled daily; blanks PII 30 days after
  `retention_until`, deletes row 90 days after
- `record_consent(dedupe_key, purpose, retention_until)` — writes Art. 7
  consent timestamp

`audit_log` records every insert/update/delete + `export`/`erase` calls and
the retention sweep. Organizer-only read access.

## Events + geofence

`events` holds the schedule, timezone, address, location (lat/lng as a
PostGIS `geography(Point, 4326)`), geofence radius and the presence grace
window. `shifts.event_id` links the shift to its event.

Flow:

- Admin or organizer creates the event and places its pin.
- A checked-in volunteer's phone calls `record_my_location(lat, lng, accuracy)`
  every minute. Each ping writes a row to `volunteer_locations` and either
  flips the assignment to `may_have_left` (ping outside the fence for longer
  than `presence_grace_sec`) or back to `present` (ping inside the fence).
- `refresh_may_have_left()` is scheduled to catch devices that stop sending
  pings: if the newest ping is older than twice the grace window, the
  assignment also goes to `may_have_left`.
- Location pings are deleted 24 h after the event ends by
  `gdpr_retention_sweep()`.

## Scheduling (pg_cron, one job per task)

Dashboard → Database → Extensions → pg_cron, then:

```sql
select cron.schedule('gdpr_retention_sweep', '0 3 * * *',
                     $$select public.gdpr_retention_sweep()$$);
select cron.schedule('refresh_may_have_left', '* * * * *',
                     $$select public.refresh_may_have_left()$$);
```
