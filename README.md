# Relay

Relay is a web app for organizing event volunteers. Organizers import a sign-up list, plan shifts and fill them. Coordinators check people in from a phone. Volunteers see their shifts, their QR pass and their hours.

**Live app: [www.arrakis.digital](https://www.arrakis.digital)**

It runs in English, Russian and Romanian, on phones and on desktop.

## The problem

Event teams collect sign-ups in forms and spreadsheets, then plan shifts by hand. The same person signs up twice, availability is free text, and nobody knows who showed up or how many hours they worked. Relay keeps all of it in one place, from the messy spreadsheet to the final hours report.

## Try it

1. Open [www.arrakis.digital](https://www.arrakis.digital) and create a volunteer account. It works right away.
2. Pick an event and register for a shift.
3. Open My Events to see the shift and its QR pass.

Coordinator and organizer accounts need approval. Choose the role at sign-up: an organizer approves coordinators, and an admin approves organizers.

## What each person can do

**Volunteer**
- Browse events and register for shifts
- Show a QR pass at check-in
- Swap a shift with another volunteer, or leave it
- Message the coordinator and ask for help
- Track hours and print a certificate
- Edit their profile, download their data, delete their account

**Coordinator**
- See their shift and its team
- Check people in and out by scanning QR passes, or mark attendance by hand
- Find a replacement when someone drops out
- Hand over to the next shift

**Organizer**
- Create, edit, publish and delete events and shifts
- Import CSV and Excel sign-up lists, and review unclear rows
- Auto-assign volunteers by availability, or assign them by hand
- Follow attendance and export hours
- Share a public schedule link that needs no login

**Admin**
- Approve organizers
- Do everything an organizer can

## In progress

These are built and being tested. They are not on the live site yet.

- Friends, and events you go to together
- Splitting one shift between two people
- Organizer approval when a volunteer joins an event
- Phone notifications when the app is closed
- Import files up to 20 MB
- Google Maps for meeting points
- Sign-up links by email for imported volunteers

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

## Personal data

| Role | What they can see |
|---|---|
| Public | Published schedule, coverage and total hours. No contact details. |
| Volunteer | Their own profile, shifts and pass |
| Coordinator | Their own shifts, and the phone numbers of people on them |
| Organizer | Events, volunteers with contact details, exports |
| Admin | The same as an organizer, plus organizer approvals |

Phone, email and age are encrypted in the database. Admins sign in with a second step from an authenticator app. Imports need confirmation that the people on the list agreed to share their details. Everyone can download or delete their own data.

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
  tests/                import and API tests
api/index.py            Vercel entry point for the API
supabase/migrations/    tables, access rules, database functions
```

## For developers

You need Node.js 20, Python 3.11, a Supabase project and the Supabase CLI.

1. Copy `backend/.env.example` to `backend/.env` and `Frontend/.env.example` to `Frontend/.env.local`, then fill them in.
2. In Supabase Vault, create `pii_master` (32 random bytes, base64) and `qr_jwt_secret`.
3. Run `make migrate` to create the database tables.
4. Run `make api` and `make web` in two terminals.

`make test` runs the tests. The API tests need a local Supabase stack in Docker, started with `supabase start` and `RELAY_LOCAL_STACK=1`.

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

Never commit `.env` files, the service-role key or real volunteer lists.
