# supabase

Migrations for the volunteering app. The main tables are `volunteers`, `events`,
`shifts` and `assignments`. Column-encrypted PII via `pgcrypto` keyed from Supabase
Vault, RLS policies for the four roles, GDPR primitives.

## One-time setup

```bash
# 1. Link to the project
supabase link --project-ref <PROJECT_REF>

# 2. Create the Vault secrets in the dashboard (Settings → Vault).
#    The list is in ../README.md. A value for pii_master:
python3 -c "import secrets, base64; print(base64.b64encode(secrets.token_bytes(32)).decode())"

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
- **admin** — only reachable from the CLI; requires TOTP MFA
  on sign-in (enforced in `app.auth.jwt_verify`).

Promote and inspect:

```bash
# bootstrap: no admin exists yet. Sign up with the dashboard, then from the
# shell (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in env):
python -m app.auth.promote_cli grant <email> admin

# later:
python -m app.auth.promote_cli grant <email> coordinator
python -m app.auth.promote_cli list
python -m app.auth.promote_cli revoke <email>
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
- `gdpr_retention_sweep()` — meant to run daily, see below; blanks PII 30 days after
  `retention_until`, deletes row 90 days after
- `record_consent(dedupe_key, purpose, retention_until)` — writes Art. 7
  consent timestamp

`audit_log` records every insert/update/delete + `export`/`erase` calls and
the retention sweep. Organizer-only read access.

## Joining, splits and friends

- `register_for_shift(shift)` returns `joined` or `requested`. The first
  sign-up for an event goes to `join_requests` and waits for
  `review_join(request, approve)`, organizer or admin only. People on the event
  or invited to the shift skip it.
- A split is two `assignments` rows on one spot. The second has `split_with`
  set and takes no extra place.
- `join_requests`, `shift_splits`, `friendships`, `push_subscriptions` and
  `account_invites` have RLS on and no policies. They are reached through
  functions only.

## Linking imported people to accounts

"Confirm email" is off, so an address typed at sign-up proves nothing. An
imported record goes to an account through the emailed link, or when an
organizer calls `link_import(imported, account)` from the Volunteers page.

## Scheduled jobs (pg_cron)

The migrations schedule these:

- `queue_shift_reminders`, hourly
- `kick_push`, every minute. It calls the API only when a push or a sign-up
  email is waiting. It needs the Vault secrets `push_url` and `push_secret`,
  and `email_on` for emails.
- `clean_up`, hourly. It deletes upload parts older than a day and old job logs.

The retention sweep is not scheduled by the migrations. Add it once:

```sql
select cron.schedule('gdpr_retention_sweep', '0 3 * * *',
                     $$select public.gdpr_retention_sweep()$$);
```
