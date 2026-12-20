"""Persist an AdapterResult into Supabase.

PII encryption happens server-side via app_pii_encrypt(). The client only ever
sends plaintext PII over a TLS connection to Postgres; the column that lands
on disk is the ciphertext. No encryption keys ever touch this process.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import psycopg  # type: ignore
from psycopg.types.json import Jsonb  # type: ignore

from app.ingest.models import AdapterResult


@dataclass(slots=True)
class WriteSummary:
    volunteers_upserted: int
    shifts_upserted: int
    assignments_upserted: int


def _conninfo() -> str:
    # Service-role DSN with sslmode=require. Never in the frontend.
    dsn = os.environ.get("SUPABASE_DB_URL")
    if not dsn:
        raise RuntimeError("SUPABASE_DB_URL is required")
    return dsn


def _purpose(event: str) -> str:
    return f"event: {event}"


def _retention(now: datetime | None = None) -> datetime:
    now = now or datetime.now(timezone.utc)
    # keep for 365 days after the event by default; the organizer can shorten
    return now + timedelta(days=365)


def write_adapter_result(
    result: AdapterResult,
    *,
    consent_given: bool,
    actor_claims: dict[str, Any] | None = None,
    event_id: str | None = None,
) -> WriteSummary:
    """
    consent_given MUST be True (Art. 6(1)(a)); callers that upload a third-party
    sign-up list on the coordinator's behalf should obtain explicit consent on
    the form itself and pass True only then.
    """
    if not consent_given:
        raise PermissionError("GDPR: refuse to write PII without a recorded consent")

    purpose = _purpose(result.event)
    retention = _retention()

    with psycopg.connect(_conninfo(), autocommit=False, prepare_threshold=None) as conn:
        # Sheets carry local wall-clock times; without this they land as UTC.
        conn.execute("set local timezone to 'Europe/Chisinau'")
        if actor_claims:
            # So triggers can read the JWT claims and audit the real actor.
            conn.execute(
                "select set_config('request.jwt.claims', %s, true)",
                (json.dumps(actor_claims),),
            )
        with conn.cursor() as cur:
            vs = _upsert_volunteers(cur, result, purpose=purpose, retention=retention)
            ss = _upsert_shifts(cur, result, event_id)
            as_ = _upsert_assignments(cur, result)
        conn.commit()
    return WriteSummary(vs, ss, as_)


def _upsert_volunteers(cur, result: AdapterResult, *, purpose: str, retention: datetime) -> int:
    sql = """
    insert into public.volunteers(
      dedupe_key, first_name, last_name,
      phone_e164_enc, phone_raw,
      email_enc, age_enc,
      availability, availability_raw,
      source_files,
      consent_given_at, purpose, retention_until
    ) values (
      %(dedupe_key)s, %(first_name)s, %(last_name)s,
      app_pii_encrypt(%(phone_e164)s), %(phone_raw)s,
      app_pii_encrypt(%(email)s), app_pii_encrypt(%(age)s),
      %(availability)s, %(availability_raw)s,
      %(source_files)s,
      now(), %(purpose)s, %(retention)s
    )
    on conflict (dedupe_key) do update set
      first_name = coalesce(excluded.first_name, public.volunteers.first_name),
      last_name  = coalesce(excluded.last_name,  public.volunteers.last_name),
      phone_e164_enc = coalesce(excluded.phone_e164_enc, public.volunteers.phone_e164_enc),
      phone_raw = coalesce(excluded.phone_raw, public.volunteers.phone_raw),
      email_enc = coalesce(excluded.email_enc, public.volunteers.email_enc),
      age_enc   = coalesce(excluded.age_enc,   public.volunteers.age_enc),
      -- an unreadable cell must not wipe times an organizer fixed by hand
      availability = case when excluded.availability = '[]'::jsonb
                          then public.volunteers.availability else excluded.availability end,
      availability_raw = coalesce(excluded.availability_raw, public.volunteers.availability_raw),
      source_files = (select array_agg(distinct x) from unnest(public.volunteers.source_files || excluded.source_files) x),
      purpose = excluded.purpose,
      retention_until = greatest(public.volunteers.retention_until, excluded.retention_until)
    """
    n = 0
    for v in result.volunteers:
        cur.execute(sql, {
            "dedupe_key": v.key,
            "first_name": v.first_name,
            "last_name": v.last_name,
            "phone_e164": v.phone_e164,
            "phone_raw": v.phone_raw,
            "email": v.email,
            "age": str(v.age) if v.age is not None else None,
            "availability": Jsonb([_slot_to_jsonable(s) for s in v.availability]),
            "availability_raw": v.availability_raw,
            "source_files": v.source_files,
            "purpose": purpose,
            "retention": retention,
        })
        n += 1
    return n


def _upsert_shifts(cur, result: AdapterResult, event_id: str | None = None) -> int:
    sql = """
    insert into public.shifts(
      dedupe_key, event, event_id, room, task, description,
      starts_at, ends_at, min_headcount, max_headcount
    ) values (
      %(dedupe_key)s, %(event)s, %(event_id)s, %(room)s, %(task)s, %(description)s,
      %(starts_at)s, %(ends_at)s, %(min_headcount)s, %(max_headcount)s
    )
    on conflict (dedupe_key) do update set
      room = excluded.room,
      task = excluded.task,
      description = coalesce(excluded.description, public.shifts.description),
      starts_at = excluded.starts_at,
      ends_at   = excluded.ends_at,
      min_headcount = greatest(public.shifts.min_headcount, excluded.min_headcount),
      max_headcount = greatest(public.shifts.max_headcount, excluded.max_headcount)
    """
    n = 0
    for s in result.shifts:
        cur.execute(sql, {
            "dedupe_key": s.key,
            "event": s.event,
            "event_id": event_id,
            "room": s.room,
            "task": s.task,
            "description": s.description,
            "starts_at": s.starts_at,
            "ends_at": s.ends_at,
            "min_headcount": s.min_headcount,
            "max_headcount": s.max_headcount,
        })
        n += 1
    return n


def _upsert_assignments(cur, result: AdapterResult) -> int:
    # Resolve the dedupe_key strings to the real UUIDs the tables use. A shift
    # that is already full is skipped; the trigger would abort the whole import.
    sql = """
    insert into public.assignments(shift_id, volunteer_id)
    select s.id, v.id
      from public.shifts s
      join public.volunteers v on v.dedupe_key = %(volunteer_key)s
     where s.dedupe_key = %(shift_key)s
       and (s.max_headcount is null or s.max_headcount >
            (select count(*) from public.assignments a where a.shift_id = s.id and a.split_with is null))
    on conflict do nothing
    """
    n = 0
    for a in result.assignments:
        cur.execute(sql, {"shift_key": a.shift_key, "volunteer_key": a.volunteer_key})
        n += cur.rowcount
    return n


def _slot_to_jsonable(s: Any) -> dict[str, Any]:
    return {
        "weekday": s.weekday,
        "start": s.start.strftime("%H:%M"),
        "end": s.end.strftime("%H:%M"),
    }
