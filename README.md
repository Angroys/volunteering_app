# Relay

Relay is a web app for organizing event volunteers. Organizers import a sign-up list, plan shifts and fill them. Coordinators check people in from a phone. Volunteers see their shifts, their QR pass and their hours.

**Live app: [www.arrakis.digital](https://www.arrakis.digital)**

It runs in English, Russian and Romanian, on phones and on desktop.

The frontend, API and database live together on `main`.

## The problem

Event teams collect sign-ups in forms and spreadsheets, then plan shifts by hand. The same person signs up twice, availability is free text, and nobody knows who showed up or how many hours they worked. Relay keeps all of it in one place, from the messy spreadsheet to the final hours report.

## Try it

1. Open [www.arrakis.digital](https://www.arrakis.digital) and create a volunteer account. It works right away.
2. Pick an event and ask to join a shift. An organizer approves you once per event.
3. Open My Events to see the shift and its QR pass.

Coordinator and organizer accounts need approval. Choose the role at sign-up: an organizer approves coordinators, and an admin approves organizers.

## What each person can do

**Volunteer**
- Browse events on a map and ask to join a shift
- Add friends and see which events they go to
- Split a shift with someone on the same event
- Get notifications on the phone with the app closed. On an iPhone, add Relay to the Home Screen first.
- Show a QR pass at check-in
- Swap a shift with another volunteer, or leave it
- Message the coordinator and ask for help
- Track hours and print a certificate
- Edit their profile, download their data, delete their account

**Coordinator**
- See their shift and its team
- Check people in and out by scanning QR passes, or by hand
- Find a replacement when someone drops out
- Hand over to the next shift

**Organizer**
- Create, edit, publish and delete events and shifts
- Approve volunteers who ask to join an event
- Import CSV and Excel sign-up lists up to 20 MB per file, and review unclear rows
- Auto-assign volunteers by availability, or assign them by hand
- Follow attendance and export hours
- Share a public schedule link that needs no login

**Admin**
- Approve organizers
- Do everything an organizer can
- See any event as an organizer, a coordinator or a volunteer

## How it works

```
Phone or desktop browser
        |
        v
React + Vite frontend            Frontend/
        |
        v
FastAPI backend, under /api      backend/
  sign-in checks, imports, assignment, check-in, export
        |
        v
Supabase Postgres                supabase/migrations/
  data, row-level security, encrypted contact details
```

Both the frontend and the API run on Vercel. People sign in with Supabase Auth. The API runs every query as the signed-in person, so the database itself decides what they can read or change.

**Import.** The pipeline reads CSV and Excel files, works out which column is which, merges duplicate people and turns text such as "Saturday morning" into times. Rows it can't read are flagged for the organizer to review.

**Check-in.** The QR pass is a signed code that expires after a short time. Hours are counted from the two scans, in and out.

**Imported people.** Someone from a sign-up list gets their record only through a personal link sent by email, or when an organizer links the account. Signing up with the same address is not enough. The links need a mail account on the server.

## Personal data

| Role | What they can see |
|---|---|
| Public | Published schedule with first names and last initials, coverage and total hours. No contact details. |
| Volunteer | Their own profile, shifts and pass |
| Coordinator | Their own shifts, and the phone numbers of people on them |
| Organizer | Own events (created or added to), their volunteers with contact details, exports |
| Admin | All events and all people, plus organizer approvals |

Names, contacts, age, availability, messages, notifications and access requests are encrypted in Relay's own tables. The key stays in Supabase Vault. Supabase Auth keeps the sign-in email and the details given at sign-up. Admins sign in with a second step from an authenticator app. Imports need confirmation that the people on the list agreed to share their details. Everyone can download or delete their own data.

## Project layout

```
Frontend/               React app
  src/pages/            screens for each role
  src/components/ui/    shared controls
  src/store/            loads data from the API
  src/i18n/             English, Russian, Romanian
backend/
  app/api/main.py       API routes
  app/ingest/           CSV and Excel import
  app/auth/             token checks and the role command
  app/notify/           phone push and sign-up email
  tests/                import and API tests
api/index.py            Vercel entry point for the API
supabase/migrations/    tables, access rules, database functions
```

## For developers

You need Node.js 20, Python 3.12, a Supabase project and the Supabase CLI. The backend also runs on Python 3.11.

1. Copy `backend/.env.example` to `backend/.env` and `Frontend/.env.example` to `Frontend/.env.local`, then fill them in.
2. In Supabase Vault, create `pii_master` (32 random bytes, base64) and `qr_jwt_secret`.
3. Apply the migrations.
4. Start the API and the frontend in two terminals.

Google Maps, phone notifications and sign-up emails are optional for local work. Without a Maps key the app draws its own map. Push and email stay off until their keys are set.

On macOS or Linux you can use Make:

```bash
(cd backend && python3.12 -m venv .venv && .venv/bin/pip install -e ".[dev]")
make migrate
make api
make web
```

On Windows, Make expects a Unix virtualenv path, so run the same steps directly:

```bash
# database
supabase db push

# API
cd backend
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -e ".[dev]"
# load backend/.env into the shell, then:
uvicorn app.api.main:app --host 0.0.0.0 --port 8089 --reload

# frontend, in a second terminal
cd Frontend
npm install
npm run dev
```

In development the frontend runs on port 5173 and passes `/api` on to the API on port 8089.

To preview an import without writing to the database:

```bash
cd backend
python -m app.ingest.cli path/to/signups.csv
```

That prints JSON with volunteers, shifts, assignments and warnings. Use the organizer import screen to save a file into the app.

### Tests

```bash
make test
```

On Windows:

```bash
cd backend
.venv\Scripts\python -m pytest -q
```

Import tests can run on their own. The API tests need a local Supabase stack in Docker:

```bash
supabase start
```

Then, from `backend/`:

```bash
RELAY_LOCAL_STACK=1 python -m pytest -q
```

On Windows PowerShell:

```powershell
$env:RELAY_LOCAL_STACK=1
python -m pytest -q
```

Grant a role from `backend/`, for example the first admin:

```bash
python -m app.auth.promote_cli grant you@example.com admin
```

### Deployment

Every push to `main` deploys to [www.arrakis.digital](https://www.arrakis.digital). The Vercel project needs these variables:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Project URL and public key |
| `SUPABASE_DB_URL` | Transaction pooler address, port 6543 |
| `SUPABASE_JWKS_URL`, `SUPABASE_JWT_AUD` | For checking sign-in tokens |
| `VITE_GOOGLE_MAPS_KEY` | Google Maps key limited to the site address. Without it a drawn map is shown. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_SECRET` | Phone notifications |
| `APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Sign-up links by email |

Phone notifications also need two Vault secrets in Supabase: `push_url`, the site address followed by `/api/internal/push`, and `push_secret`, the same value as `PUSH_SECRET`. Email needs a third one, `email_on`. Apply new migrations before deploying code that uses them.

Never commit `.env` files, the service-role key or real volunteer lists.
