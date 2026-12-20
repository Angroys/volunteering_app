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
            if event_id:
                # Who the event's organizers may see, also without a shift.
                cur.execute("""insert into public.event_volunteers(event_id, volunteer_id)
                               select %s, v.id from sealed.volunteers v
                                where v.dedupe_key in (select app_blind(k) from unnest(%s::text[]) k)
                               on conflict do nothing""", (event_id, [v.key for v in result.volunteers]))
            ss = _upsert_shifts(cur, result, event_id)
            as_ = _upsert_assignments(cur, result, event_id)
        conn.commit()
    return WriteSummary(vs, ss, as_)


def _upsert_volunteers(cur, result: AdapterResult, *, purpose: str, retention: datetime) -> int:
    sql = """
    insert into sealed.volunteers(
      dedupe_key, first_name_enc, last_name_enc,
      phone_e164_enc, phone_raw_enc,
      email_enc, age_enc,
      availability_enc, availability_raw_enc,
      source_files,
      consent_given_at, purpose, retention_until
    ) values (
      %(dedupe_key)s, app_seal(%(first_name)s), app_seal(%(last_name)s),
      app_pii_encrypt(%(phone_e164)s), app_seal(%(phone_raw)s),
      app_pii_encrypt(%(email)s), app_pii_encrypt(%(age)s),
      app_seal(nullif(%(availability)s, '[]'::jsonb)::text), app_seal(%(availability_raw)s),
      %(source_files)s,
      now(), %(purpose)s, %(retention)s
    )
    on conflict (dedupe_key) do update set
      -- someone with an account keeps their own details; a sheet only fills what is missing
      first_name_enc = case when sealed.volunteers.auth_user_id is null then coalesce(excluded.first_name_enc, sealed.volunteers.first_name_enc)
        else coalesce(sealed.volunteers.first_name_enc, excluded.first_name_enc) end,
      last_name_enc = case when sealed.volunteers.auth_user_id is null then coalesce(excluded.last_name_enc, sealed.volunteers.last_name_enc)
        else coalesce(sealed.volunteers.last_name_enc, excluded.last_name_enc) end,
      phone_e164_enc = case when sealed.volunteers.auth_user_id is null then coalesce(excluded.phone_e164_enc, sealed.volunteers.phone_e164_enc)
        else coalesce(sealed.volunteers.phone_e164_enc, excluded.phone_e164_enc) end,
      phone_raw_enc = case when sealed.volunteers.auth_user_id is null then coalesce(excluded.phone_raw_enc, sealed.volunteers.phone_raw_enc)
        else coalesce(sealed.volunteers.phone_raw_enc, excluded.phone_raw_enc) end,
      email_enc = case when sealed.volunteers.auth_user_id is null then coalesce(excluded.email_enc, sealed.volunteers.email_enc)
        else coalesce(sealed.volunteers.email_enc, excluded.email_enc) end,
      age_enc = case when sealed.volunteers.auth_user_id is null then coalesce(excluded.age_enc, sealed.volunteers.age_enc)
        else coalesce(sealed.volunteers.age_enc, excluded.age_enc) end,
      -- empty availability is null here, so an unreadable cell doesn't wipe times an organizer fixed by hand
      availability_enc = coalesce(excluded.availability_enc, sealed.volunteers.availability_enc),
      availability_raw_enc = coalesce(excluded.availability_raw_enc, sealed.volunteers.availability_raw_enc),
      source_files = (select array_agg(distinct x) from unnest(sealed.volunteers.source_files || excluded.source_files) x),
      purpose = excluded.purpose,
      retention_until = greatest(sealed.volunteers.retention_until, excluded.retention_until)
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
      where public.shifts.event_id is not distinct from excluded.event_id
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


def _upsert_assignments(cur, result: AdapterResult, event_id: str | None = None) -> int:
    # Resolve the dedupe_key strings to the real UUIDs the tables use. A shift
    # that is already full is skipped; the trigger would abort the whole import.
    sql = """
    insert into public.assignments(shift_id, volunteer_id)
    select s.id, v.id
      from public.shifts s
      join sealed.volunteers v on v.dedupe_key = app_blind(%(volunteer_key)s)
     where s.dedupe_key = %(shift_key)s
       and s.event_id is not distinct from %(event_id)s::uuid
       and (s.max_headcount is null or s.max_headcount >
            (select count(*) from public.assignments a where a.shift_id = s.id and a.split_with is null))
    on conflict do nothing
    """
    n = 0
    for a in result.assignments:
        cur.execute(sql, {"shift_key": a.shift_key, "volunteer_key": a.volunteer_key, "event_id": event_id})
        n += cur.rowcount
    return n


def _slot_to_jsonable(s: Any) -> dict[str, Any]:
    return {
        "weekday": s.weekday,
        "start": s.start.strftime("%H:%M"),
        "end": s.end.strftime("%H:%M"),
    }
