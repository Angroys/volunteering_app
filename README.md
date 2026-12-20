# Relay — Volunteer Shifts

Relay is a web app for organizing event volunteers: import a sign-up list, assign shifts, check people in from a phone, and publish a public schedule with coverage and hours.

The repository is split across two branches:

| Branch | What it contains |
|---|---|
| [`main`](https://github.com/Angroys/volunteering_app/tree/main) | Frontend (Relay UI) |
| [`backend`](https://github.com/Angroys/volunteering_app/tree/backend) | FastAPI backend, ingest pipeline, and Supabase migrations |

Clone both if you want the full application.

```bash
git clone https://github.com/Angroys/volunteering_app.git
cd volunteering_app
git fetch origin backend
```

## What you can do

**Volunteer**
- Browse events, register, and see assigned shifts
- Show a QR pass for check-in
- Request a shift swap, read notifications, and track hours

**Coordinator**
- Open the assigned shift and team roster
- Check volunteers in by QR scan or by marking Present / Late / Absent
- See shift coverage and send announcements

**Organizer**
- Create events and shifts
- Import CSV/XLSX sign-up lists, review duplicates and availability
- Auto-assign volunteers, fill uncovered shifts, and export attendance
- Publish the schedule

**Admin**
- Review access requests and grant roles

**Public visitor**
- Open the published schedule with no login
- See shifts, open spots, and total volunteer hours

## Architecture

```
Phone / desktop browser
        │
        ▼
Relay frontend  (React + Vite)          branch: main
        │
        ▼
FastAPI backend                         branch: backend
  • JWT auth and role checks
  • CSV/XLSX ingest, dedupe, availability parsing
  • assignment, check-in, hours, export
        │
        ▼
Supabase Postgres
  • volunteers, shifts, assignments, events, notifications
  • row-level security and role-aware views
  • encrypted phone, email, and age
```

The frontend on `main` currently runs as a self-contained demo with local mock data. The backend on `backend` is the live API and database.

## Prerequisites

- Node.js 20+ and npm
- Python 3.11+
- A [Supabase](https://supabase.com) project (backend only)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (optional, for migrations)

## Start the frontend

From the `main` branch:

```bash
git checkout main
cd Frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### Demo sign-in

The login screen lets you pick a role. Password for the demo accounts is `demo1234`.

| Role | Email | Lands on |
|---|---|---|
| Volunteer | `volunteer@example.com` | `/volunteer` |
| Organizer | `organizer@example.com` | `/organizer` |
| Coordinator | `coordinator@example.com` | `/coordinator` |
| Admin | use **Platform Admin** on the login screen | `/admin` |

Public schedule demo: [http://localhost:5173/s/valea-morilor](http://localhost:5173/s/valea-morilor)

Other useful scripts:

```bash
npm run build     # production build
npm run preview   # preview the build
```

## Start the backend

From the `backend` branch:

```bash
git checkout backend
```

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
| `SUPABASE_JWT_SECRET` | Local JWT verification |
| `SUPABASE_JWKS_URL` | Production JWT verification (use this or the secret) |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin role CLI only — never put this in the frontend |

### 2. Prepare the database

In the Supabase dashboard, create two Vault secrets:

- `pii_master` — 32 random bytes, base64-encoded
- `qr_jwt_secret` — secret used to sign short-lived QR check-in tokens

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

Promote a user after they sign up:

```bash
cd backend
python -m app.auth.promote_cli grant alice@example.com coordinator
python -m app.auth.promote_cli list
```

The first admin is granted the same way: `grant you@example.com admin`. Admin sign-in requires a verified email and TOTP MFA.

## API overview

| Method | Path | Who |
|---|---|---|
| `GET` | `/healthz` | Anyone |
| `GET` | `/public/events` | Anyone |
| `GET` | `/public/schedule` | Anyone |
| `GET` | `/me` | Signed-in user |
| `GET` | `/me/qr` | Volunteer |
| `GET` | `/me/notifications` | Volunteer |
| `POST` | `/me/swap` | Volunteer |
| `POST` | `/coordinator/check_in` | Coordinator |
| `POST` | `/coordinator/check_out` | Coordinator |
| `POST` | `/coordinator/mark_attendance` | Coordinator |
| `POST` | `/coordinator/announce` | Coordinator |
| `GET` | `/coordinator/coverage` | Coordinator |
| `GET` | `/coordinator/uncovered` | Coordinator |
| `POST` | `/organizer/assign` | Organizer |
| `POST` | `/organizer/offline_reconcile` | Coordinator+ |
| `GET` | `/organizer/hours` | Organizer |
| `GET` | `/organizer/export.csv` | Organizer |

## Tests

Backend ingest tests need the local `data/tekwill/` CSV fixtures:

```bash
cd backend
pytest -q
```

Or from the repo root:

```bash
make test
```

## Project layout

```
Frontend/                 Relay UI (main)
  src/pages/              volunteer, organizer, coordinator, admin, auth
  src/components/ui/      shared layout and controls
  src/data/mockData.ts    demo data

backend/                  API and ingest (backend)
  app/api/main.py         FastAPI routes
  app/ingest/             CSV/XLSX pipeline
  app/auth/               JWT verify and role CLI
  app/db/writer.py        persist ingest results
  tests/                  pipeline smoke tests

supabase/migrations/      schema, RLS, GDPR, QR, assignment, public API
Makefile                  api, test, migrate helpers
```

## Notes

- Keep `backend/.env` and the Supabase service-role key off GitHub.
- Do not commit volunteer CSVs that contain real names or phone numbers.
- Frontend and backend currently live on separate branches; merge them before treating the UI as a live client of the API.

## License

No license file is published in this repository yet.
