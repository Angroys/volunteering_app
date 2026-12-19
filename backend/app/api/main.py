from __future__ import annotations

import csv
import io
import os
from datetime import datetime
from typing import Any

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.responses import PlainTextResponse
from psycopg.rows import dict_row
from pydantic import BaseModel

from app.auth.jwt_verify import Caller, verify_jwt


def _db_url() -> str:
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        raise RuntimeError("SUPABASE_DB_URL not set")
    return url


def connect() -> psycopg.Connection:
    return psycopg.connect(_db_url(), row_factory=dict_row)


def caller(authorization: str | None = Header(default=None)) -> Caller | None:
    if authorization is None or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1]
    try:
        return verify_jwt(token)
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))


def require(role: str, c: Caller | None) -> Caller:
    if c is None:
        raise HTTPException(401, "auth required")
    order = {"volunteer": 0, "coordinator": 1, "organizer": 2, "admin": 3}
    if order.get(c.role, -1) < order.get(role, 99):
        raise HTTPException(status_code=403, detail=f"need {role}")
    return c


app = FastAPI(title="Volunteering backend", version="0.1.0")


# -------------------------------------------------------------------------
# PUBLIC (anon-friendly)
# -------------------------------------------------------------------------
@app.get("/public/schedule")
def public_schedule(event: str | None = Query(default=None)) -> dict[str, Any]:
    with connect() as c:
        rows = c.execute(
            "select * from public.get_schedule_public(%s)", (event,)
        ).fetchall()
    return {"shifts": rows}


@app.get("/public/events")
def public_events() -> dict[str, Any]:
    with connect() as c:
        rows = c.execute("select * from public.get_event_summary_public()").fetchall()
    return {"events": rows}


# -------------------------------------------------------------------------
# VOLUNTEER (self)
# -------------------------------------------------------------------------
class SwapIn(BaseModel):
    shift_from: str
    shift_to: str


@app.get("/me")
def me(c: Caller | None = Depends(caller)) -> dict[str, Any]:
    if c is None:
        raise HTTPException(401, "auth required")
    with connect() as conn:
        row = conn.execute(
            "select * from public.volunteers_self limit 1"
        ).fetchone()
    return {"self": row, "role": c.role}


@app.get("/me/qr")
def me_qr(ttl: int = 120, c: Caller | None = Depends(caller)) -> dict[str, str]:
    if c is None:
        raise HTTPException(401, "auth required")
    with connect() as c:
        tok = c.execute("select public.my_qr_token(%s)", (ttl,)).fetchone()
    return {"token": tok["my_qr_token"]}


@app.get("/me/notifications")
def my_notifications(c: Caller | None = Depends(caller)) -> dict[str, Any]:
    if c is None:
        raise HTTPException(401, "auth required")
    with connect() as c:
        rows = c.execute(
            """select id, kind, title, body, shift_id, send_at, read_at
               from public.notifications
               order by send_at desc limit 50"""
        ).fetchall()
    return {"notifications": rows}


@app.post("/me/swap")
def me_swap(body: SwapIn, c: Caller | None = Depends(caller)) -> dict[str, str]:
    if c is None:
        raise HTTPException(401, "auth required")
    with connect() as c:
        c.execute(
            "select public.swap_assignment(%s, %s)", (body.shift_from, body.shift_to)
        )
        c.commit()
    return {"status": "ok"}


# -------------------------------------------------------------------------
# COORDINATOR
# -------------------------------------------------------------------------
class CheckInIn(BaseModel):
    token: str
    shift_id: str


class MarkIn(BaseModel):
    volunteer_id: str
    shift_id: str
    status: str


class AnnounceIn(BaseModel):
    title: str
    body: str | None = None
    event: str | None = None
    shift_id: str | None = None


@app.post("/coordinator/check_in")
def coord_check_in(body: CheckInIn, c: Caller | None = Depends(caller)) -> dict[str, Any]:
    require("coordinator", c)
    with connect() as c:
        r = c.execute(
            "select public.coordinator_check_in(%s, %s) as r",
            (body.token, body.shift_id),
        ).fetchone()
        c.commit()
    return r["r"]


@app.post("/coordinator/check_out")
def coord_check_out(body: CheckInIn, c: Caller | None = Depends(caller)) -> dict[str, Any]:
    require("coordinator", c)
    with connect() as c:
        r = c.execute(
            "select public.coordinator_check_out(%s, %s) as r",
            (body.token, body.shift_id),
        ).fetchone()
        c.commit()
    return r["r"]


@app.post("/coordinator/mark_attendance")
def coord_mark(body: MarkIn, c: Caller | None = Depends(caller)) -> dict[str, str]:
    require("coordinator", c)
    with connect() as c:
        c.execute(
            "select public.mark_attendance(%s, %s, %s::public.assignment_status)",
            (body.volunteer_id, body.shift_id, body.status),
        )
        c.commit()
    return {"status": "ok"}


@app.post("/coordinator/announce")
def coord_announce(body: AnnounceIn, c: Caller | None = Depends(caller)) -> dict[str, int]:
    require("coordinator", c)
    with connect() as c:
        r = c.execute(
            "select public.announce(%s, %s, %s, %s) as n",
            (body.title, body.body, body.event, body.shift_id),
        ).fetchone()
        c.commit()
    return {"notified": r["n"]}


@app.get("/coordinator/coverage")
def coord_coverage(c: Caller | None = Depends(caller)) -> dict[str, Any]:
    require("coordinator", c)
    with connect() as c:
        rows = c.execute("select * from public.shift_coverage").fetchall()
    return {"coverage": rows}


@app.get("/coordinator/uncovered")
def coord_uncovered(c: Caller | None = Depends(caller)) -> dict[str, Any]:
    require("coordinator", c)
    with connect() as c:
        rows = c.execute("select * from public.uncovered_shifts").fetchall()
    return {"uncovered": rows}


# -------------------------------------------------------------------------
# ORGANIZER
# -------------------------------------------------------------------------
class AssignIn(BaseModel):
    event: str


class OfflineBatch(BaseModel):
    records: list[dict[str, Any]]


@app.post("/organizer/assign")
def org_assign(body: AssignIn, c: Caller | None = Depends(caller)) -> dict[str, Any]:
    require("organizer", c)
    with connect() as c:
        rows = c.execute(
            "select * from public.assign_volunteers(%s)", (body.event,)
        ).fetchall()
        c.commit()
    return {"assigned": rows, "count": len(rows)}


@app.post("/organizer/offline_reconcile")
def org_offline(body: OfflineBatch, c: Caller | None = Depends(caller)) -> dict[str, Any]:
    require("coordinator", c)
    with connect() as c:
        import json as _json
        r = c.execute(
            "select public.offline_checkin_reconcile(%s::jsonb) as r",
            (_json.dumps(body.records),),
        ).fetchone()
        c.commit()
    return r["r"]


@app.get("/organizer/export.csv", response_class=PlainTextResponse)
def org_export_csv(event: str | None = None, c: Caller | None = Depends(caller)) -> str:
    require("organizer", c)
    with connect() as c:
        rows = c.execute(
            "select * from public.organizer_attendance_export(%s)", (event,)
        ).fetchall()
    if not rows:
        return ""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    for r in rows:
        writer.writerow({k: ("" if v is None else v) for k, v in r.items()})
    return buf.getvalue()


@app.get("/organizer/hours")
def org_hours(c: Caller | None = Depends(caller)) -> dict[str, Any]:
    require("organizer", c)
    with connect() as c:
        by_volunteer = c.execute("select * from public.hours_by_volunteer").fetchall()
        by_event = c.execute("select * from public.hours_by_event").fetchall()
    return {"by_volunteer": by_volunteer, "by_event": by_event}


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    with connect() as c:
        r = c.execute("select now() as now").fetchone()
    return {"db_now": str(r["now"])}
