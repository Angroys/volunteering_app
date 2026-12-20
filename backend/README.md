# backend · data ingestion

My slice: take whatever a coordinator uploads (CSV, XLSX, pasted rows, a
future webhook from a Google Form) and turn it into three typed record lists
the rest of the app runs on. No DB writes here, no HTTP. I hand off pure
dataclasses.

## No per-file adapters, no hardcoded columns

One generic adapter handles every upload. Column names are never in code.
`app/ingest/schema.yaml` lists the canonical fields and their aliases
(Romanian + English + Russian); you add synonyms by editing that file.

The sniffer scores every column against every field with:

- **rapidfuzz** for header similarity (handles typos, missing diacritics,
  reorderings)
- content heuristics using **phonenumbers** for phones (international-aware,
  not a regex that pretends Moldova), a regex pass for times and emails, a
  numeric content pass for headcounts

Each field can set its own `threshold:` in the YAML. `age` needs a near-
exact header match (0.9); `name` needs 0.75 so that "Responsabil Voluntari"
doesn't win over "Nume Prenume". The matcher is greedy: one column serves
one field.

When the heuristic leaves fields unmapped and `TGV_INGEST_LLM=1` is set, an
optional LLM pass (any OpenAI-compatible endpoint, such as Groq or OpenRouter)
looks at the remaining columns' headers and the masked shape of 5 cells each,
and fills in the gaps. Names and phones are never sent.
When the endpoint isn't reachable, nothing breaks — the heuristic result
stands. See `app/ingest/llm_mapper.py`.

## Pipeline

```
upload bytes / path
  → raw_loader      csv|xlsx → list[list[str]]
  → sniffer         header-row detect + per-field column scoring
  → generic.adapt   row-by-row typing via parsers, one try/except per row
  → dedupe          merge across uploads (phone > email > folded-name)
  → AdapterResult   handed off
```

## Canonical output (what the DB layer gets)

```python
VolunteerRecord(first_name, last_name, phone_e164, phone_raw, email,
                age, availability: list[Slot], availability_raw,
                source_files, key)
Slot(weekday, start, end)                 # weekday: 0=Mon..6=Sun, -1=any
ShiftRecord(event, room, task, description, starts_at, ends_at,
            min_headcount, max_headcount, key)
AssignmentRecord(shift_key, volunteer_key)
AdapterResult(event, source_file, volunteers[], shifts[], assignments[],
              warnings[], metadata, confidence)
```

`AdapterResult.confidence` ∈ [0, 1] = share of data rows where every mapped
field parsed without a warning. UI rule: ≥ 0.9 silent import, 0.6–0.9 show a
preview, < 0.6 force the mapping screen.

## Parsers return (value, raw, warning)

Each parser never raises. A dirty cell becomes a `Warning_` attached to the
row. The record keeps both the typed value and the raw string, so a
coordinator can fix it in place.

- `parse_phone` — strip Excel "68490439.0", handle Moldova shortcuts,
  defer to `phonenumbers` where possible
- `parse_name` — Romanian "Last First" convention; single-token stays in
  last_name
- `parse_time_range` — `9:00 - 13:00`, `9-13`, `09:00–13:30`; single time
  assumes a 4-hour shift
- `parse_headcount` — "2.0", "2-4", "min 1, max 3", "~5"
- `parse_availability` — regex-and-dictionary over RO/EN weekdays and
  bands (morning/afternoon/evening/all day/dimineață/după-amiază/seara/
  toată ziua); unparsed strings stay in `availability_raw`

## Messy data policy

- A single bad row never kills a file; row-level warnings, not exceptions.
- A single bad file never kills a batch; `ingest_many` swallows per-file
  errors into `warnings`.
- Nothing is silently dropped. A cell that cannot be typed shows up in
  both `raw` and in `warnings`, so the UI can render a "fix" affordance.

## Smoke-tests

Four back-compat CSVs live in `data/tekwill/`. The test suite
(`tests/test_pipeline.py`) asserts the sniffer picks the right columns for
each one and that cross-file dedupe never produces two records with the
same phone.

```
cd backend
uv sync
uv run pytest -q
uv run python -m app.ingest.cli ../data/tekwill/ture_2026.csv
```

Current results on the five test files:

| File | Vols | Shifts | Confidence |
|---|---|---|---|
| ture_2026.csv | 11 | 11 | 1.00 |
| ture_2025_01.csv | 10 | 10 | 1.00 |
| ture_2025_03.csv | 9 | 10 | 0.90 |
| voluntari_2025_06.csv | 22 | 0 | 1.00 |
| ture_2024_06.csv | 13 | 0 | 0.59 |

The 2024 file is the "messy sheet" case: narrative rows, no real header,
multiple names per cell. It still parses 13 volunteers and raises 10 row-
level warnings. Nothing crashes.

## Where this plugs into the rest of the app

`app.db.writer.write_adapter_result` takes an `AdapterResult` and upserts
into the three Supabase tables. PII fields (phone, email, age) go through
`app_pii_encrypt()` on the Postgres side, so the column on disk is
ciphertext keyed from Supabase Vault. See `../supabase/README.md`.

Auth: `app.auth.verify_jwt(token)` validates a Supabase session JWT (HS256
locally, JWKS in prod) and returns the caller's role. Writers pass its
claims to `write_adapter_result(..., actor_claims=...)` so the audit log
records who did what.

## Layout

```
backend/
  pyproject.toml
  app/
    __init__.py
    ingest/
      __init__.py           # public: ingest, ingest_many, dataclasses
      schema.yaml           # canonical fields + aliases, per-field thresholds
      raw_loader.py         # bytes → list[list[str]]
      sniffer.py            # rapidfuzz + content scoring
      llm_mapper.py         # optional OpenAI-compatible fallback
      parsers/
        phone.py            # uses phonenumbers
        name.py
        time_range.py
        headcount.py
        availability.py
      generic.py            # the one adapter
      dedupe.py
      pipeline.py           # ingest() and ingest_many()
      cli.py                # python -m app.ingest.cli <file>
      quarantine.py
  tests/
    test_pipeline.py
```

## Env knobs

```
TGV_INGEST_LLM=1                           # turn on the LLM fallback
TGV_INGEST_LLM_URL=https://<llm-host>/v1
TGV_INGEST_LLM_MODEL=MiniCPM5-15B-A2.5B
TGV_INGEST_LLM_API_KEY=sk-local
```
