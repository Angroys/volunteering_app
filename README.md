# Relay — Volunteer Shifts

Relay is a web app for organizing event volunteers: import a sign-up list, assign shifts, check people in from a phone, and publish a public schedule with coverage and hours.

```bash
git clone https://github.com/Angroys/volunteering_app.git
cd volunteering_app
```

## What you can do

**Volunteer**
- Browse events, register, and see assigned shifts
- Show a QR pass for check-in
- Leave a shift or swap it with another volunteer, read notifications, and track hours
- Edit your profile and the times you're free, download your data, delete your account

**Coordinator**
- Open the assigned shift and team roster
- Check volunteers in by QR scan or by marking Present / Late / Absent
- See shift coverage and send announcements

**Organizer**
- Create, edit, unpublish and delete events and shifts
- Approve coordinators
- Import CSV/XLSX sign-up lists, review duplicates and availability
- Auto-assign volunteers, fill uncovered shifts, and export attendance
- Publish the schedule

**Admin**
- Approve organizers

**Public visitor**
- Open the published schedule with no login
- See shifts, open spots, and total volunteer hours

## Architecture

```
Phone / desktop browser
        │
        ▼
Relay frontend  (React + Vite)          Frontend/
        │
        ▼
FastAPI backend                         backend/
  • JWT auth and role checks
  • CSV/XLSX ingest, dedupe, availability parsing
  • assignment, check-in, hours, export
        │
        ▼
Supabase Postgres                       supabase/migrations/
  • volunteers, shifts, assignments, events, notifications
  • row-level security and role-aware views
  • encrypted phone, email, and age
```

The frontend signs people in with Supabase Auth and sends the session token to the API. The API runs every query as that person, so the row policies in the migrations decide what they can see. The browser only holds the project URL and the public anon key.

## Prerequisites

- Node.js 20+ and npm
- Python 3.11+
- A [Supabase](https://supabase.com) project
- [Supabase CLI](https://supabase.com/docs/guides/cli) (optional, for migrations)

## Start the backend

### 1. Configure environment

```bash
cd backend
copy .env.example .env     # Windows
# cp .env.example .env     # macOS / Linux
```

Fill in `backend/.env`:

| Variable | Purpose |
|---|---|
| `SUPABASE_DB_URL` | Postgres connection string |
| `SUPABASE_JWKS_URL` | Checks sign-in tokens: `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` |
| `SUPABASE_JWT_SECRET` | Older projects with a shared JWT secret, instead of the URL above |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin role CLI only — never put this in the frontend |

### 2. Prepare the database

In the Supabase dashboard, create two Vault secrets:

- `pii_master` — 32 random bytes, base64-encoded
- `qr_jwt_secret` — secret used to sign short-lived QR check-in tokens

Under Authentication → URL Configuration, add the address the app runs on with `/**` at the end, otherwise confirmation and password emails link to the wrong place. Keep "Confirm email" on: an imported volunteer is linked to whoever confirms that email address.

Then apply migrations:

```bash
supabase db push
```

Or, from the repo root, if `backend/.env` is filled in:

```bash
make migrate
```

### 3. Install and run the API

```bash
cd backend
python -m venv .venv

# Windows
.venv\Scripts\activate
# macOS / Linux
# source .venv/bin/activate

pip install -e ".[dev]"
uvicorn app.api.main:app --app-dir . --host 0.0.0.0 --port 8089 --reload
```

From the repo root you can also use:

```bash
make api
```

API: [http://localhost:8089](http://localhost:8089)  
Health check: [http://localhost:8089/healthz](http://localhost:8089/healthz)  
Interactive docs: [http://localhost:8089/docs](http://localhost:8089/docs)

Authenticated routes expect:

```http
Authorization: Bearer <supabase-access-token>
```

## Start the frontend

```bash
cp Frontend/.env.example Frontend/.env.local   # project URL and anon key
make web
```

Open [http://localhost:5173](http://localhost:5173). Vite passes `/api` on to the API on port 8089, so start that first.

The QR scanner needs a phone camera, which browsers only open over HTTPS or on localhost.

## Deploy to Vercel

`vercel.json` builds the frontend and runs the API as one Python function under `/api`. Set these in the Vercel project:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Same as `Frontend/.env.local` |
| `SUPABASE_DB_URL` | The **transaction pooler** string (port 6543) |
| `SUPABASE_JWKS_URL`, `SUPABASE_JWT_AUD` | Same as `backend/.env` |

The app doesn't use the service-role key, so leave it out. Vercel limits uploads to 4.5 MB per request.

## Import a sign-up list

The ingest pipeline accepts CSV and XLSX. It maps messy headers, merges duplicates, parses free-text availability such as `Saturday morning`, and keeps going when a row is incomplete.

```bash
cd backend
python -m app.ingest.cli path/to/signups.csv
```

That prints a JSON result with volunteers, shifts, assignments, and warnings.

To persist a parsed result, use `app.db.writer.write_adapter_result(...)` with recorded consent.

Sample Tekwill CSVs stay in a local `data/` folder and are gitignored because they contain personal data.

## Roles and personal data

| Role | Access |
|---|---|
| Admin | Grant roles, full operational access |
| Organizer | Events, import, assignment, full volunteer PII, export |
| Coordinator | Own shifts, check-in, coverage; phone only for volunteers on those shifts |
| Volunteer | Own profile, own shifts, own QR pass |
| Public | Schedule, coverage, and total hours; no private contact data |

Phone, email, and age are encrypted at rest. Role-aware database views decide what each caller can read.

Everyone starts as a volunteer. People ask for coordinator or organizer access at sign-up; an organizer approves coordinators and an admin approves organizers. The command line can also grant a role:

```bash
cd backend
python -m app.auth.promote_cli grant alice@example.com coordinator
python -m app.auth.promote_cli list
```

The first admin is granted the same way: `grant you@example.com admin`. Admin sign-in requires a verified email and TOTP MFA.

## API overview

The full list is at `/docs` on the running API. Paths start with who may call them:

| Prefix | Who |
|---|---|
| `/public` | Anyone |
| `/me`, `/schedule`, `/shifts` | Signed-in user |
| `/staff`, `/coordinator` | Coordinator, for their own shifts |
| `/organizer` | Organizer |

## Tests

Ingest tests need the local `data/tekwill/` CSV fixtures. API tests need a local stack in Docker and are skipped otherwise:

```bash
supabase start
cd backend
RELAY_LOCAL_STACK=1 pytest -q
```

Or from the repo root:

```bash
make test
```

## Project layout

```
Frontend/                 Relay UI
  src/pages/              volunteer, organizer, coordinator, admin, auth
  src/components/ui/      shared layout and controls
  src/store/              loads data from the API
  src/i18n/               English, Russian, Romanian; wrap new text in tr('...') and add it to phrases.ts
  src/data/mockData.ts    old demo data, no longer used

backend/                  API and ingest
  app/api/main.py         FastAPI routes
  app/ingest/             CSV/XLSX pipeline
  app/auth/               JWT verify and role CLI
  app/db/writer.py        persist ingest results
  tests/                  ingest and API tests

api/index.py              Vercel entry point for the API

supabase/migrations/      schema, RLS, GDPR, QR, assignment, public API
Makefile                  api, test, migrate helpers
```

## Notes

- Keep `backend/.env` and the Supabase service-role key off GitHub.
- Do not commit volunteer CSVs that contain real names or phone numbers.
- Friends, split shifts and the reminder choices have screens but no backend yet.

## License

No license file is published in this repository yet.
