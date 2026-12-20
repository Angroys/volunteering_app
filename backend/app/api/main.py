from __future__ import annotations

import csv
import io
import json
import os
import re
import secrets
from collections import Counter
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta
from typing import Annotated, Any, Iterator, Literal
from uuid import UUID

import psycopg
from fastapi import Body, Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

from app.auth.jwt_verify import Caller, verify_jwt
from app.db.writer import write_adapter_result
from app.ingest._text import fold
from app.ingest.models import AdapterResult, ShiftRecord, VolunteerRecord
from app.ingest.parsers.phone import parse_phone
from app.ingest.pipeline import ingest_many
from app.notify import mail, push
from app.notify.text import translate

TZ = "Europe/Chisinau"
MAX_UPLOAD = 20 * 1024 * 1024
MAX_PART = 4 * 1024 * 1024  # Vercel refuses bodies over 4.5 MB
MAX_IMAGE = 2 * 1024 * 1024


def _db_url() -> str:
    url = os.environ.get("SUPABASE_DB_URL")
    if not url:
        raise RuntimeError("SUPABASE_DB_URL not set")
    return url


@contextmanager
def connect(caller: Caller | None) -> Iterator[psycopg.Connection]:
    """One transaction, run as the caller.

    The DSN logs in as the table owner, which skips RLS. Dropping to the
    client role and setting the JWT claims makes auth.uid(), app_role() and
    every policy see the person who made the request.
    """
    # No prepared statements: Supabase's transaction pooler doesn't keep them.
    with psycopg.connect(_db_url(), row_factory=dict_row, prepare_threshold=None) as conn:
        conn.execute(f"set local timezone to '{TZ}'")  # readable times in the CSV export
        if caller is None:
            conn.execute("set local role anon")
        else:
            conn.execute("select set_config('request.jwt.claims', %s, true)",
                         (json.dumps(caller.raw_claims),))
            conn.execute("set local role authenticated")
        yield conn


def _caller(authorization: str | None = Header(default=None)) -> Caller:
    if authorization is None or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "sign in first")
    try:
        return verify_jwt(authorization.split(" ", 1)[1])
    except Exception as e:
        raise HTTPException(401, str(e))


ORDER = {"volunteer": 0, "coordinator": 1, "organizer": 2, "admin": 3}


def _at_least(role: str):
    def dep(caller: Caller = Depends(_caller)) -> Caller:
        if ORDER[caller.role] < ORDER[role]:
            raise HTTPException(403, f"need {role}")
        return caller
    return dep


Signed = Annotated[Caller, Depends(_caller)]
Coordinator = Annotated[Caller, Depends(_at_least("coordinator"))]
Organizer = Annotated[Caller, Depends(_at_least("organizer"))]

app = FastAPI(title="Volunteering backend", version="0.2.0")

# Not needed in dev (Vite proxies /api). Set it when the frontend is hosted
# on another origin: FRONTEND_ORIGINS=https://relay.example
if origins := [o.strip() for o in os.environ.get("FRONTEND_ORIGINS", "").split(",") if o.strip()]:
    app.add_middleware(CORSMiddleware, allow_origins=origins,
                       allow_methods=["*"], allow_headers=["Authorization", "Content-Type"])


@app.exception_handler(psycopg.Error)
def _db_error(_: Request, e: psycopg.Error) -> JSONResponse:
    """`raise exception` texts in our RPCs are written for people; the rest isn't."""
    known = {
        psycopg.errors.RaiseException: (400, e.diag.message_primary),
        psycopg.errors.InsufficientPrivilege: (403, "not allowed"),
        psycopg.errors.UniqueViolation: (409, "already exists"),
        psycopg.errors.CheckViolation: (422, "those values are not valid"),
        psycopg.errors.ForeignKeyViolation: (404, "not found"),
    }
    for cls, (status, msg) in known.items():
        if isinstance(e, cls):
            return JSONResponse({"detail": msg}, status)
    raise e


def _all(caller: Caller | None, sql: str, args: tuple = ()) -> list[dict[str, Any]]:
    with connect(caller) as conn:
        return conn.execute(sql, args).fetchall()


def _scalar(caller: Caller | None, sql: str, args: tuple = ()) -> Any:
    rows = _all(caller, sql, args)
    return next(iter(rows[0].values())) if rows else None


# -------------------------------------------------------------------------
# PUBLIC
# -------------------------------------------------------------------------
@app.get("/public/schedule")
def public_schedule(event: str | None = None) -> dict[str, Any]:
    return {"shifts": _all(None, "select * from public.get_schedule_public(%s)", (event,))}


@app.get("/public/events")
def public_events() -> dict[str, Any]:
    return {"events": _all(None, "select * from public.get_event_summary_public()")}


@app.get("/public/events/{slug}")
def public_event(slug: str) -> dict[str, Any]:
    ev = _scalar(None, "select public.get_event_public(%s)", (slug,))
    if ev is None:
        raise HTTPException(404, "no published schedule here")
    return ev


@app.get("/public/push_key")
def push_key() -> dict[str, str]:
    if not push.configured():
        raise HTTPException(404, "push notifications are not set up on this server")
    return {"key": os.environ["VAPID_PUBLIC_KEY"]}


@app.post("/internal/push", include_in_schema=False)
def deliver(x_push_secret: Annotated[str, Header()] = "") -> dict[str, Any]:
    """Called by the database (kick_push) when someone has something waiting."""
    expected = os.environ.get("PUSH_SECRET", "")
    if not expected or not secrets.compare_digest(x_push_secret.encode(), expected.encode()):
        raise HTTPException(404, "Not Found")
    return {"push": push.send_waiting(_db_url()), "mail": mail.send_waiting(_db_url())}


@app.get("/public/invites/{token}")
def read_invite(token: str) -> dict[str, str]:
    rows = _all(None, "select * from public.read_invite(%s)", (token,))
    if not rows:
        raise HTTPException(404, "this invite link is no longer valid")
    return rows[0]


@app.get("/public/friend-link/{token}")
def read_friend_link(token: str) -> dict[str, str]:
    return _friend_link_name(_scalar(None, "select public.read_friend_link(%s)", (token,)))


def _friend_link_name(name: str | None) -> dict[str, str]:
    if name is None:
        raise HTTPException(404, "this friend link is no longer valid")
    return {"name": name}


@app.get("/public/images/{image_id}")
def event_image(image_id: UUID) -> Response:
    rows = _all(None, "select * from public.event_image(%s)", (image_id,))
    if not rows:
        raise HTTPException(404, "no such image")
    return Response(rows[0]["data"], media_type=rows[0]["type"], headers={
        "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"})


# -------------------------------------------------------------------------
# ANY SIGNED-IN USER
# -------------------------------------------------------------------------
class SlotIn(BaseModel):
    weekday: int = Field(ge=-1, le=6)
    start: time
    end: time


def _slots(slots: list[SlotIn]) -> Jsonb:
    if any(s.end <= s.start for s in slots):
        raise HTTPException(422, "each time slot must end after it starts")
    return Jsonb([{"weekday": s.weekday, "start": s.start.strftime("%H:%M"), "end": s.end.strftime("%H:%M")}
                  for s in slots])


class ProfileIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field("", max_length=80)
    phone: str = Field("", max_length=40)
    age: int | None = Field(None, ge=10, le=120)
    availability: list[SlotIn] = Field([], max_length=30)


class ConfirmIn(BaseModel):
    coming: bool


class HelpIn(BaseModel):
    shift_id: UUID
    topic: str = Field(min_length=1, max_length=120)


class MessageIn(BaseModel):
    to: UUID
    body: str = Field(min_length=1, max_length=2000)


class SwapIn(BaseModel):
    from_shift: UUID
    to_shift: UUID
    partner: UUID | None = None  # None: anyone on that shift can take it


class SwapAnswerIn(BaseModel):
    accept: bool


Lang = Literal["en", "ru", "ro"]


class SettingsIn(BaseModel):
    lang: Lang | None = None
    notify_off: list[Annotated[str, Field(max_length=30)]] | None = Field(None, max_length=20)
    share_events: bool | None = None


class PushIn(BaseModel):
    endpoint: str = Field(max_length=1000)
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class PushOffIn(BaseModel):
    endpoint: str = Field(max_length=1000)


class FriendIn(BaseModel):
    who: str = Field(min_length=1, max_length=200)


class SplitIn(BaseModel):
    shift_id: UUID
    partner: UUID
    handover_at: datetime


@app.get("/me")
def me(c: Signed) -> dict[str, Any]:
    with connect(c) as conn:
        conn.execute("select public.ensure_my_account()")
        profile = conn.execute("select * from public.volunteers_self").fetchone()
        request = conn.execute(
            "select role, status, organization from public.access_requests where user_id = auth.uid()"
        ).fetchone()
        settings = conn.execute("select public.my_settings() as s").fetchone()["s"]
    if profile is None:
        raise HTTPException(410, "this account was deleted")
    return {"self": profile, "role": c.role, "email": c.email, "access_request": request,
            "settings": settings}


@app.get("/schedule")
def schedule(c: Signed) -> dict[str, Any]:
    return {"events": _scalar(c, "select public.app_schedule()")}


@app.get("/me/assignments")
def my_assignments(c: Signed) -> dict[str, Any]:
    return {"assignments": _all(c, """
        select shift_id, status, confirmed_at, checked_in_at, checked_out_at, minutes_worked, covers_from, covers_to
          from public.assignments where volunteer_id = public.my_volunteer_id()""")}


@app.post("/me/shifts/{shift_id}")
def register(shift_id: UUID, c: Signed) -> dict[str, str]:
    return {"status": _scalar(c, "select public.register_for_shift(%s)", (shift_id,))}  # joined | requested


@app.get("/me/requests")
def my_join_requests(c: Signed) -> dict[str, Any]:
    return {"joins": _all(c, "select * from public.my_join_requests()")}


@app.delete("/me/requests/{shift_id}")
def cancel_join(shift_id: UUID, c: Signed) -> dict[str, str]:
    _all(c, "select public.cancel_join(%s)", (shift_id,))
    return {"status": "ok"}


@app.put("/me/shifts/{shift_id}/confirm")
def confirm(shift_id: UUID, body: ConfirmIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.confirm_my_shift(%s, %s)", (shift_id, body.coming))
    return {"status": "ok"}


@app.get("/me/qr")
def me_qr(c: Signed, ttl: int = 120) -> dict[str, str]:
    return {"token": _scalar(c, "select public.my_qr_token(%s)", (ttl,))}


@app.get("/me/notifications")
def my_notifications(c: Signed, lang: Lang = "en") -> dict[str, Any]:
    rows = _all(c, """
        select id, kind, title, body, shift_id, send_at, read_at
          from public.notifications
         where volunteer_id = public.my_volunteer_id() and send_at <= now() and not muted
         order by send_at desc limit 50""")
    for row in rows:
        row["title"], row["body"] = translate(row["kind"], row["title"], row["body"], lang)
    return {"notifications": rows}


@app.post("/me/notifications/read")
def read_notifications(c: Signed) -> dict[str, str]:
    with connect(c) as conn:
        conn.execute("""update public.notifications set read_at = now()
                         where volunteer_id = public.my_volunteer_id()
                           and read_at is null and send_at <= now()""")
    return {"status": "ok"}


@app.put("/me/settings")
def update_settings(body: SettingsIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.update_my_settings(%s, %s, %s)", (body.lang, body.notify_off, body.share_events))
    return {"status": "ok"}


@app.post("/me/push")
def push_on(body: PushIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.save_push(%s, %s, %s)", (body.endpoint, body.p256dh, body.auth))
    return {"status": "ok"}


@app.post("/me/push/off")
def push_off(body: PushOffIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.remove_push(%s)", (body.endpoint,))
    return {"status": "ok"}


@app.get("/me/friends")
def my_friends(c: Signed) -> dict[str, Any]:
    with connect(c) as conn:
        return {"friends": conn.execute("select * from public.my_friends()").fetchall(),
                "events_together": conn.execute("select public.events_with_friends() as n").fetchone()["n"]}


@app.get("/me/friend-suggestions")
def friend_suggestions(c: Signed) -> dict[str, Any]:
    return {"suggestions": _all(c, "select * from public.friend_suggestions()")}


@app.post("/me/friends")
def add_friend(body: FriendIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.request_friend(%s)", (body.who,))
    return {"status": "ok"}


@app.post("/me/friends/{friend_id}")
def answer_friend(friend_id: UUID, body: SwapAnswerIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.answer_friend(%s, %s)", (friend_id, body.accept))
    return {"status": "ok"}


@app.delete("/me/friends/{friend_id}")
def remove_friend(friend_id: UUID, c: Signed) -> dict[str, str]:
    _all(c, "select public.remove_friend(%s)", (friend_id,))
    return {"status": "ok"}


@app.get("/me/friend-link")
def my_friend_link(c: Signed) -> dict[str, str]:
    return {"token": _scalar(c, "select public.my_friend_link()")}


@app.post("/me/friend-link")
def new_friend_link(c: Signed) -> dict[str, str]:
    """The old link stops working."""
    return {"token": _scalar(c, "select public.replace_friend_link()")}


@app.post("/me/friend-link/{token}/accept")
def accept_friend_link(token: str, c: Signed) -> dict[str, str]:
    return _friend_link_name(_scalar(c, "select public.accept_friend_link(%s)", (token,)))


@app.get("/me/splits")
def my_splits(c: Signed) -> dict[str, Any]:
    return {"splits": _all(c, "select * from public.my_splits()")}


@app.get("/shifts/{shift_id}/split_partners")
def split_partners(shift_id: UUID, c: Signed) -> dict[str, Any]:
    return {"partners": _all(c, "select * from public.split_partners(%s)", (shift_id,))}


@app.post("/me/splits")
def request_split(body: SplitIn, c: Signed) -> dict[str, Any]:
    return {"id": _scalar(c, "select public.request_split(%s, %s, %s)",
                          (body.shift_id, body.partner, body.handover_at))}


@app.post("/me/splits/{split_id}")
def answer_split(split_id: UUID, body: SwapAnswerIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.answer_split(%s, %s)", (split_id, body.accept))
    return {"status": "ok"}


@app.delete("/me/splits/{split_id}")
def cancel_split(split_id: UUID, c: Signed) -> dict[str, str]:
    _all(c, "select public.cancel_split(%s)", (split_id,))
    return {"status": "ok"}


@app.get("/me/messages")
def my_messages(c: Signed) -> dict[str, Any]:
    rows = _all(c, """
        select id, sender_id = public.my_volunteer_id() as mine,
               case when sender_id = public.my_volunteer_id() then recipient_id else sender_id end as other_id,
               body, created_at
          from public.messages order by created_at desc limit 500""")
    return {"messages": rows[::-1]}


@app.post("/me/messages")
def send_message(body: MessageIn, c: Signed) -> dict[str, str]:
    with connect(c) as conn:
        conn.execute("""insert into public.messages(sender_id, recipient_id, body)
                        values (public.my_volunteer_id(), %s, %s)""", (body.to, body.body))
    return {"status": "ok"}


@app.post("/me/help")
def help_request(body: HelpIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.request_help(%s, %s)", (body.shift_id, body.topic))
    return {"status": "ok"}


@app.put("/me/profile")
def update_profile(body: ProfileIn, c: Signed) -> dict[str, str]:
    phone = parse_phone(body.phone).value if body.phone.strip() else None
    if body.phone.strip() and not phone:
        raise HTTPException(422, "check the phone number")
    _all(c, "select public.update_my_profile(%s, %s, %s, %s, %s)",
         (body.first_name, body.last_name, phone, body.age, _slots(body.availability)))
    return {"status": "ok"}


@app.get("/me/export")
def export_me(c: Signed) -> dict[str, Any]:
    return _scalar(c, "select public.export_my_data()")


@app.delete("/me")
def delete_me(c: Signed) -> dict[str, str]:
    _all(c, "select public.delete_my_account()")
    return {"status": "ok"}


@app.delete("/me/shifts/{shift_id}")
def leave(shift_id: UUID, c: Signed) -> dict[str, str]:
    _all(c, "select public.leave_shift(%s)", (shift_id,))
    return {"status": "ok"}


@app.get("/me/swaps")
def my_swaps(c: Signed) -> dict[str, Any]:
    return {"swaps": _all(c, "select * from public.my_swaps()")}


@app.get("/shifts/{shift_id}/partners")
def swap_partners(shift_id: UUID, c: Signed) -> dict[str, Any]:
    return {"partners": _all(c, "select * from public.swap_partners(%s)", (shift_id,))}


@app.post("/me/swaps")
def request_swap(body: SwapIn, c: Signed) -> dict[str, Any]:
    return {"id": _scalar(c, "select public.request_swap(%s, %s, %s)",
                          (body.from_shift, body.to_shift, body.partner))}


@app.post("/me/swaps/{swap_id}")
def answer_swap(swap_id: UUID, body: SwapAnswerIn, c: Signed) -> dict[str, str]:
    _all(c, "select public.answer_swap(%s, %s)", (swap_id, body.accept))
    return {"status": "ok"}


@app.delete("/me/swaps/{swap_id}")
def cancel_swap(swap_id: UUID, c: Signed) -> dict[str, str]:
    _all(c, "select public.cancel_swap(%s)", (swap_id,))
    return {"status": "ok"}


# -------------------------------------------------------------------------
# COORDINATOR (own shifts) AND ORGANIZER (shifts of own events)
# -------------------------------------------------------------------------
class ScanIn(BaseModel):
    token: str
    shift_id: UUID


class MarkIn(BaseModel):
    volunteer_id: UUID
    shift_id: UUID
    status: Literal["planned", "present", "late", "absent"]


class HandIn(BaseModel):
    volunteer_id: UUID
    shift_id: UUID
    mark: Literal["in", "out", "absent", "undo"]


class AnnounceIn(BaseModel):
    title: str
    body: str | None = None
    event: str | None = None
    shift_id: UUID | None = None


class AssignOneIn(BaseModel):
    volunteer_id: UUID


class InviteIn(BaseModel):
    volunteer_ids: list[UUID]


class ReviewIn(BaseModel):
    approve: bool


class OfflineBatch(BaseModel):
    records: list[dict[str, Any]]


@app.get("/staff/roster")
def roster(c: Coordinator) -> dict[str, Any]:
    """Everyone on the caller's shifts. RLS narrows it to own shifts for coordinators."""
    return {"roster": _all(c, """
        select a.shift_id, a.volunteer_id, v.first_name, v.last_name, a.status,
               a.confirmed_at, a.checked_in_at, a.checked_out_at, a.minutes_worked, a.covers_from, a.covers_to
          from public.assignments a
          join public.volunteers_coordinator v on v.id = a.volunteer_id
         where public.can_manage_shift(a.shift_id)
         order by v.first_name, v.last_name""")}


@app.get("/staff/shifts/{shift_id}/candidates")
def candidates(shift_id: UUID, c: Coordinator) -> dict[str, Any]:
    return {"candidates": _all(c, "select * from public.shift_candidates(%s)", (shift_id,))}


@app.post("/staff/shifts/{shift_id}/assign")
def assign_one(shift_id: UUID, body: AssignOneIn, c: Coordinator) -> dict[str, str]:
    _all(c, "select public.assign_to_shift(%s, %s)", (shift_id, body.volunteer_id))
    return {"status": "ok"}


@app.get("/staff/shifts/{shift_id}/invites")
def invites(shift_id: UUID, c: Coordinator) -> dict[str, Any]:
    return {"invites": _all(c, "select * from public.shift_invites(%s)", (shift_id,))}


@app.post("/staff/shifts/{shift_id}/invites")
def invite(shift_id: UUID, body: InviteIn, c: Coordinator) -> dict[str, int]:
    return {"sent": _scalar(c, "select public.invite_to_shift(%s, %s)", (shift_id, body.volunteer_ids))}


@app.get("/staff/access_requests")
def access_requests(c: Organizer) -> dict[str, Any]:
    return {"requests": _all(c, """
        select id, role, full_name, email, organization, status, created_at, reviewed_at
          from public.access_requests where user_id <> auth.uid() order by created_at desc""")}


@app.post("/staff/access_requests/{request_id}")
def review(request_id: UUID, body: ReviewIn, c: Organizer) -> dict[str, str]:
    _all(c, "select public.review_access_request(%s, %s)", (request_id, body.approve))
    return {"status": "ok"}


@app.post("/coordinator/check_in")
def coord_check_in(body: ScanIn, c: Coordinator) -> dict[str, Any]:
    return _scalar(c, "select public.coordinator_check_in(%s, %s)", (body.token, body.shift_id))


@app.post("/coordinator/check_out")
def coord_check_out(body: ScanIn, c: Coordinator) -> dict[str, Any]:
    return _scalar(c, "select public.coordinator_check_out(%s, %s)", (body.token, body.shift_id))


@app.post("/coordinator/mark_attendance")
def coord_mark(body: MarkIn, c: Coordinator) -> dict[str, str]:
    _all(c, "select public.mark_attendance(%s, %s, %s::public.assignment_status)",
         (body.volunteer_id, body.shift_id, body.status))
    return {"status": "ok"}


@app.post("/coordinator/mark")
def coord_mark_by_hand(body: HandIn, c: Coordinator) -> dict[str, str]:
    _all(c, "select public.mark_by_hand(%s, %s, %s)", (body.volunteer_id, body.shift_id, body.mark))
    return {"status": "ok"}


@app.post("/coordinator/announce")
def coord_announce(body: AnnounceIn, c: Coordinator) -> dict[str, int]:
    return {"notified": _scalar(c, "select public.announce(%s, %s, %s, %s)",
                                (body.title, body.body, body.event, body.shift_id))}


@app.get("/coordinator/coverage")
def coord_coverage(c: Coordinator) -> dict[str, Any]:
    return {"coverage": _all(c, "select * from public.shift_coverage")}


@app.get("/coordinator/uncovered")
def coord_uncovered(c: Coordinator) -> dict[str, Any]:
    return {"uncovered": _all(c, "select * from public.uncovered_shifts")}


@app.post("/organizer/offline_reconcile")
def org_offline(body: OfflineBatch, c: Coordinator) -> dict[str, Any]:
    return _scalar(c, "select public.offline_checkin_reconcile(%s)", (Jsonb(body.records),))


# -------------------------------------------------------------------------
# ORGANIZER
# -------------------------------------------------------------------------
class EventIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str | None = None
    starts_on: date
    ends_on: date
    street: str | None = None
    landmark: str | None = None
    image: str | None = Field(None, pattern=r"^/(public/)?images/[\w.-]+$")
    # None, from an app opened before photos were added, leaves them as they are.
    photos: list[Annotated[str, Field(pattern=r"^/public/images/[\w.-]+$")]] | None = Field(None, max_length=8)
    min_age: int | None = None
    map_x: float = Field(46, ge=0, le=100)
    map_y: float = Field(52, ge=0, le=100)
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)


class ShiftIn(BaseModel):
    event_id: UUID
    task: str = Field(min_length=1, max_length=160)
    description: str | None = None
    starts_at: datetime  # naive, Chișinău wall-clock time
    ends_at: datetime
    min_headcount: int = Field(ge=1)
    max_headcount: int | None = Field(None, ge=1)  # None: no limit
    coordinator_id: UUID | None = None
    allow_split: bool = False


class AssignIn(BaseModel):
    event: str
    dry_run: bool = False
    expected: list[tuple[UUID, UUID]] | None = None  # (shift, volunteer) pairs from the preview


def _event_args(b: EventIn) -> dict[str, Any]:
    if b.ends_on < b.starts_on:
        raise HTTPException(422, "the event ends before it starts")
    return b.model_dump() | {
        "name": b.name.strip(),
        "starts_at": datetime.combine(b.starts_on, time()), "ends_at": datetime.combine(b.ends_on, time(23, 59)),
        "address": " · ".join(p for p in (b.landmark, b.street) if p) or None}


def _name_is_free(conn: psycopg.Connection, name: str, event_id: UUID | None = None) -> None:
    """Shifts and reports still refer to events by name."""
    if conn.execute("select public.event_name_taken(%s, %s) as taken", (name, event_id)).fetchone()["taken"]:
        raise HTTPException(409, "an event with this name already exists")


def _latin_slug(name: str) -> str:
    """For links: accents become plain letters, other alphabets are left out."""
    return re.sub(r"[^a-z0-9]+", "-", fold(name)).strip("-")


@app.post("/organizer/events")
def create_event(body: EventIn, c: Organizer) -> dict[str, Any]:
    args = _event_args(body)
    args["slug"] = f"{_latin_slug(args['name'])[:60] or 'event'}-{secrets.token_hex(2)}"
    with connect(c) as conn:
        _name_is_free(conn, args["name"])
        return conn.execute(f"""
            insert into public.events(slug, name, description, starts_at, ends_at, street, landmark,
                                      address, image, photos, min_age, map_x, map_y, lat, lng, owner_user_id)
            values (%(slug)s, %(name)s, %(description)s, %(starts_at)s::timestamp at time zone '{TZ}',
                    %(ends_at)s::timestamp at time zone '{TZ}', %(street)s, %(landmark)s,
                    %(address)s, %(image)s, coalesce(%(photos)s::text[], '{{}}'), %(min_age)s, %(map_x)s, %(map_y)s, %(lat)s, %(lng)s, auth.uid())
            returning id, slug""", args).fetchone()


@app.put("/organizer/events/{event_id}")
def update_event(event_id: UUID, body: EventIn, c: Organizer) -> dict[str, Any]:
    args = _event_args(body) | {"id": event_id}
    with connect(c) as conn:
        _name_is_free(conn, args["name"], event_id)
        row = conn.execute(f"""
            update public.events set name = %(name)s, description = %(description)s,
                   starts_at = %(starts_at)s::timestamp at time zone '{TZ}',
                   ends_at = %(ends_at)s::timestamp at time zone '{TZ}',
                   street = %(street)s, landmark = %(landmark)s, address = %(address)s, image = %(image)s,
                   photos = coalesce(%(photos)s::text[], photos),
                   min_age = %(min_age)s, map_x = %(map_x)s, map_y = %(map_y)s,
                   lat = %(lat)s, lng = %(lng)s
             where id = %(id)s returning id, slug""", args).fetchone()
        if row is None:
            raise HTTPException(404, "event not found")
        conn.execute("update public.shifts set event = %(name)s where event_id = %(id)s", args)
    return row


@app.delete("/organizer/events/{event_id}")
def delete_event(event_id: UUID, c: Organizer) -> dict[str, str]:
    _all(c, "select public.delete_event(%s)", (event_id,))
    return {"status": "ok"}


class OrganizerIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)


@app.get("/organizer/events/{event_id}/organizers")
def event_organizers(event_id: UUID, c: Organizer) -> dict[str, Any]:
    return {"organizers": _all(c, "select * from public.list_event_organizers(%s)", (event_id,))}


@app.post("/organizer/events/{event_id}/organizers")
def add_organizer(event_id: UUID, body: OrganizerIn, c: Organizer) -> dict[str, str]:
    return {"name": _scalar(c, "select public.add_event_organizer(%s, %s)", (event_id, body.email))}


@app.delete("/organizer/events/{event_id}/organizers/{user_id}")
def remove_organizer(event_id: UUID, user_id: UUID, c: Organizer) -> dict[str, str]:
    _all(c, "select public.remove_event_organizer(%s, %s)", (event_id, user_id))
    return {"status": "ok"}


@app.post("/organizer/images")
def upload_image(c: Organizer, file: Annotated[UploadFile, File()]) -> dict[str, str]:
    data = file.file.read(MAX_IMAGE + 1)
    if len(data) > MAX_IMAGE:
        raise HTTPException(413, "the photo is larger than 2 MB")
    # What the bytes say, not what the browser claims.
    kind = ("image/jpeg" if data[:3] == b"\xff\xd8\xff" else
            "image/png" if data[:8] == b"\x89PNG\r\n\x1a\n" else
            "image/webp" if data[:4] == b"RIFF" and data[8:12] == b"WEBP" else None)
    if kind is None:
        raise HTTPException(422, "use a JPEG, PNG or WebP photo")
    image_id = _scalar(c, "insert into public.event_images(type, data) values (%s, %s) returning id", (kind, data))
    return {"path": f"/public/images/{image_id}"}


@app.post("/organizer/events/{event_id}/publish")
def publish_event(event_id: UUID, c: Organizer) -> dict[str, Any]:
    rows = _all(c, """update public.events set published_at = coalesce(published_at, now())
                       where id = %s returning slug, published_at""", (event_id,))
    if not rows:
        raise HTTPException(404, "event not found")
    return rows[0]


@app.delete("/organizer/events/{event_id}/publish")
def unpublish_event(event_id: UUID, c: Organizer) -> dict[str, str]:
    if not _all(c, "update public.events set published_at = null where id = %s returning id", (event_id,)):
        raise HTTPException(404, "event not found")
    return {"status": "ok"}


def _shift_args(b: ShiftIn) -> dict[str, Any]:
    if b.ends_at <= b.starts_at:
        raise HTTPException(422, "the shift ends before it starts")
    if b.max_headcount is not None and b.max_headcount < b.min_headcount:
        raise HTTPException(422, "maximum is below the minimum")
    return b.model_dump() | {
        "starts_at": b.starts_at.replace(tzinfo=None), "ends_at": b.ends_at.replace(tzinfo=None)}


@app.post("/organizer/shifts")
def create_shift(body: ShiftIn, c: Organizer) -> dict[str, Any]:
    rows = _all(c, f"""
        insert into public.shifts(dedupe_key, event, event_id, task, description, starts_at, ends_at,
                                  min_headcount, max_headcount, coordinator_id, allow_split)
        select 'manual:' || gen_random_uuid(), e.name, e.id, %(task)s, %(description)s,
               %(starts_at)s::timestamp at time zone '{TZ}', %(ends_at)s::timestamp at time zone '{TZ}',
               %(min_headcount)s, %(max_headcount)s, %(coordinator_id)s, %(allow_split)s
          from public.events e where e.id = %(event_id)s returning id""", _shift_args(body))
    if not rows:
        raise HTTPException(404, "event not found")
    return rows[0]


@app.put("/organizer/shifts/{shift_id}")
def update_shift(shift_id: UUID, body: ShiftIn, c: Organizer) -> dict[str, Any]:
    rows = _all(c, f"""
        update public.shifts set task = %(task)s, description = %(description)s,
               starts_at = %(starts_at)s::timestamp at time zone '{TZ}',
               ends_at = %(ends_at)s::timestamp at time zone '{TZ}',
               min_headcount = %(min_headcount)s, max_headcount = %(max_headcount)s,
               coordinator_id = %(coordinator_id)s, allow_split = %(allow_split)s
         where id = %(id)s returning id""", _shift_args(body) | {"id": shift_id})
    if not rows:
        raise HTTPException(404, "shift not found")
    return rows[0]


@app.delete("/organizer/shifts/{shift_id}")
def delete_shift(shift_id: UUID, c: Organizer) -> dict[str, str]:
    _all(c, "select public.delete_shift(%s)", (shift_id,))
    return {"status": "ok"}


@app.get("/organizer/volunteers")
def volunteers(c: Organizer) -> dict[str, Any]:
    return {"volunteers": _all(c, """
        select id, first_name, last_name, phone_e164, phone_raw, email, age, availability, availability_raw
          from public.volunteers_organizer
         where id not in (select id from public.staff_volunteers())
         order by first_name, last_name""")}


@app.put("/organizer/volunteers/{volunteer_id}/availability")
def set_availability(volunteer_id: UUID, body: list[SlotIn], c: Organizer) -> dict[str, str]:
    if not _scalar(c, "select public.set_volunteer_availability(%s, %s)", (volunteer_id, _slots(body))):
        raise HTTPException(404, "volunteer not found")
    return {"status": "ok"}


@app.get("/organizer/joins")
def waiting_joins(c: Organizer) -> dict[str, Any]:
    return {"waiting": _all(c, "select * from public.waiting_joins()")}


@app.post("/organizer/joins/{request_id}")
def review_join(request_id: UUID, body: ReviewIn, c: Organizer) -> dict[str, str]:
    _all(c, "select public.review_join(%s, %s)", (request_id, body.approve))
    return {"status": "ok"}


class LinkIn(BaseModel):
    imported: UUID
    account: UUID


@app.get("/organizer/matches")
def import_matches(c: Organizer) -> dict[str, Any]:
    return {"matches": _all(c, "select * from public.import_matches()")}


@app.post("/organizer/matches")
def link_import(body: LinkIn, c: Organizer) -> dict[str, str]:
    _all(c, "select public.link_import(%s, %s)", (body.imported, body.account))
    return {"status": "ok"}


@app.get("/organizer/coordinators")
def coordinators(c: Organizer) -> dict[str, Any]:
    return {"coordinators": _all(c, "select * from public.coordinator_list()")}


@app.post("/organizer/assign")
def org_assign(body: AssignIn, c: Organizer) -> dict[str, Any]:
    """With dry_run the same engine runs and the transaction is rolled back."""
    with connect(c) as conn:
        rows = conn.execute("""
            select a.shift_id, a.volunteer_id,
                   (select public.short_name(v.first_name, v.last_name) from public.volunteers v where v.id = a.volunteer_id) as name
              from public.assign_volunteers(%s) a""", (body.event,)).fetchall()
        no_times = conn.execute("""
            select count(*) as n from public.volunteers v
             where v.deleted_at is null and v.availability = '[]'::jsonb
               and v.id not in (select id from public.staff_volunteers())""").fetchone()["n"]
        if body.expected is not None and {(r["shift_id"], r["volunteer_id"]) for r in rows} != set(body.expected):
            conn.rollback()
            raise HTTPException(409, "the plan has changed, check it again")
        if body.dry_run:
            conn.rollback()
    return {"assigned": rows, "count": len(rows), "no_times": no_times}


class UploadRef(BaseModel):
    """A file sent in parts beforehand, see put_part."""
    id: UUID
    name: str = Field(max_length=200)


@app.put("/organizer/uploads/{upload_id}/{part}")
def put_part(upload_id: UUID, part: int, c: Organizer,
             data: Annotated[bytes, Body(media_type="application/octet-stream")]) -> dict[str, str]:
    if not 0 < len(data) <= MAX_PART:
        raise HTTPException(413, "each part must be 4 MB or less")
    with connect(c) as conn:
        # Sent again after a dropped connection: the new bytes replace the old.
        # Row security refuses a part that belongs to someone else.
        conn.execute("""insert into public.upload_parts(upload, part, owner, data) values (%s, %s, auth.uid(), %s)
                        on conflict (upload, part) do update set data = excluded.data, created_at = now()""",
                     (upload_id, part, data))
    return {"status": "ok"}


@app.delete("/organizer/uploads/{upload_id}")
def drop_upload(upload_id: UUID, c: Organizer) -> dict[str, str]:
    """A file that was removed or cancelled. Its parts hold personal data."""
    with connect(c) as conn:
        conn.execute("delete from public.upload_parts where upload = %s and owner = auth.uid()", (upload_id,))
    return {"status": "ok"}


def _parse_refs(uploads: str) -> list[UploadRef]:
    try:
        return TypeAdapter(list[UploadRef]).validate_json(uploads)
    except ValidationError:
        raise HTTPException(422, "check the uploaded files")


def _rekey(volunteers: list[VolunteerRecord], known: dict[str, str]) -> dict[str, str]:
    """{key from the sheet: key the person already has}, matched by email.

    An email that several people in the import share says nothing about which
    of them is on record, so they keep their own keys.
    """
    def email(v: VolunteerRecord) -> str:
        return (v.email or "").strip().lower()
    people = Counter(map(email, volunteers))
    return {v.key: known[email(v)] for v in volunteers if people[email(v)] == 1 and email(v) in known}


def _event_day(day: date, first: date, last: date) -> date:
    """A day and month without a year, in the year of the event. For an event
    over New Year it's the year that puts the day nearest to the event."""
    def days_off(d: date) -> int:
        return max((first - d).days, (d - last).days, 0)
    fits = []
    for year in range(first.year, last.year + 1):
        try:
            fits.append(day.replace(year=year))
        except ValueError:
            pass   # 29 February
    return min(fits, key=days_off) if fits else first


def _set_day(s: ShiftRecord, first: date, last: date) -> None:
    """The parser marks a missing date, or a missing year, with 1970."""
    if s.starts_at is None or s.starts_at.year != 1970:
        return
    day = _event_day(s.starts_at.date(), first, last) if s.has_day else first
    s.starts_at = datetime.combine(day, s.starts_at.time())
    if s.ends_at:
        s.ends_at = datetime.combine(day, s.ends_at.time())
        if s.ends_at <= s.starts_at:
            s.ends_at += timedelta(days=1)


def _preview_details(r: AdapterResult) -> dict[str, Any]:
    """What the organizer checks before saving: columns, the first shifts."""
    files = []
    for name, src in r.metadata["per_source"].items():
        sheets = src["sheets"] or {"": src["column_picks"]}
        ignored = src["sheets_ignored"] or {"": src["ignored_columns"]}
        files.append({"name": name, "sheets": [{
            "title": title if len(sheets) > 1 else "",
            "columns": [{"field": field, "index": p["index"], "header": p["header"], "samples": p["samples"],
                         "guessed": p["method"] != "header"}
                        for field, p in sorted(picks.items(), key=lambda x: x[1]["index"])],
            "ignored": ignored.get(title, []),
        } for title, picks in sheets.items()]})
    shifts = [{
        "room": s.room, "task": s.task,
        "day": f"{s.starts_at:%d.%m}" if s.starts_at and s.has_day else None,
        "start": f"{s.starts_at:%H:%M}" if s.starts_at else None,
        "end": f"{s.ends_at:%H:%M}" if s.ends_at else None,
    } for s in r.shifts[:5]]
    return {"files": files, "first_shifts": shifts}


def _parse_uploads(c: Caller, files: list[UploadFile], refs: list[UploadRef]) -> tuple[AdapterResult, dict[str, Any]]:
    uploads = [(f.filename or "upload.csv", f.file.read(MAX_UPLOAD + 1)) for f in files]
    for ref in refs:
        data = _scalar(c, "select string_agg(data, ''::bytea order by part) from public.upload_parts where upload = %s", (ref.id,))
        if not data:
            raise HTTPException(410, "the uploaded file expired, choose it again")
        uploads.append((ref.name, bytes(data)))
    if not uploads:
        raise HTTPException(422, "choose a file first")
    if any(len(data) > MAX_UPLOAD for _, data in uploads):
        raise HTTPException(413, "each file must be 20 MB or smaller")
    r = ingest_many(uploads)
    merges = [w for w in r.warnings if w.kind.startswith("merge")]
    people = Counter(a.shift_key for a in r.assignments)
    # The page translates the text, then fills in the args.
    notes = [{"file": None, "text": "{0}: {1} people for {2} place, the rest won't be assigned" if s.max_headcount == 1
              else "{0}: {1} people for {2} places, the rest won't be assigned",
              "args": [s.task or s.room or "–", people[s.key], s.max_headcount]}
             for s in r.shifts if s.max_headcount and people[s.key] > s.max_headcount]
    for w in r.warnings:
        text = w.message
        if w.kind == "exception":   # a Python error tells the organizer nothing
            row = re.match(r"row \d+: ", text)
            text = f"{row[0]}this row could not be read" if row else "this file could not be read"
        notes.append({"file": w.source_file, "text": text, "args": []})
    notes = notes[:20]
    summary = {
        "volunteers": len(r.volunteers), "shifts": len(r.shifts), "assignments": len(r.assignments),
        "to_review": sum(1 for v in r.volunteers if v.availability_raw and not v.availability),
        "merge_conflicts": len(merges),
        "confidence": min((p["confidence"] for p in r.metadata["per_source"].values()), default=0),
        "warnings": [n["text"].format(*n["args"]) if n["args"] else n["text"] for n in notes],
        "notes": notes,
    }
    return r, summary


@app.post("/organizer/import/preview")
def import_preview(
    c: Organizer,
    files: Annotated[list[UploadFile], File()] = [],
    uploads: Annotated[str, Form()] = "[]",
) -> dict[str, Any]:
    r, summary = _parse_uploads(c, files, _parse_refs(uploads))
    return summary | _preview_details(r) | {"mail_ready": mail.configured()}


@app.post("/organizer/import")
def import_commit(
    c: Organizer,
    event_id: Annotated[UUID, Form()],
    files: Annotated[list[UploadFile], File()] = [],
    uploads: Annotated[str, Form()] = "[]",
    consent: Annotated[bool, Form()] = False,
) -> dict[str, Any]:
    if not consent:
        raise HTTPException(422, "confirm that these people agreed to share their data")
    refs = _parse_refs(uploads)
    r, summary = _parse_uploads(c, files, refs)
    if not r.volunteers and not r.shifts:
        raise HTTPException(422, "no volunteers or shifts found in these files")

    with connect(c) as conn:
        ev = conn.execute(
            f"select id, name, (starts_at at time zone '{TZ}')::date as day, "
            f"(ends_at at time zone '{TZ}')::date as last_day from public.events "
            "where id = %s and public.manages_event(id)",
            (event_id,)).fetchone()
        # People who already have a record under another key (signed up in the
        # app, for example) keep it instead of getting a second one.
        known = {row["email"]: row["dedupe_key"] for row in conn.execute(
            "select email, dedupe_key from public.known_emails(%s)",
            ([v.email.strip().lower() for v in r.volunteers if v.email],))}
    if ev is None:
        raise HTTPException(404, "event not found")

    rekey = _rekey(r.volunteers, known)
    for v in r.volunteers:
        v.key = rekey.get(v.key, v.key)
        if v.key.startswith("name:"):  # a bare name is no proof it's the same person as at another event
            rekey[v.key] = f"{ev['id']}:{v.key}"
            v.key = rekey[v.key]
    r.event = ev["name"]
    for s in r.shifts:
        s.key, s.event = f"{ev['id']}:{s.key}", ev["name"]
        _set_day(s, ev["day"], ev["last_day"])
    for a in r.assignments:
        a.shift_key = f"{ev['id']}:{a.shift_key}"
        a.volunteer_key = rekey.get(a.volunteer_key, a.volunteer_key)

    write_adapter_result(r, consent_given=True, actor_claims=c.raw_claims, event_id=str(ev["id"]))
    with connect(c) as conn:
        conn.execute("delete from public.upload_parts where upload = any(%s)", ([ref.id for ref in refs],))
        summary["invited"] = conn.execute("select public.queue_account_invites(%s) as n",
                                          ([v.key for v in r.volunteers],)).fetchone()["n"]
    summary["mail_ready"] = mail.configured()
    return summary


@app.get("/organizer/export.csv", response_class=PlainTextResponse)
def org_export_csv(c: Organizer, event: str | None = None) -> str:
    rows = _all(c, "select * from public.organizer_attendance_export(%s)", (event,))
    if not rows:
        return ""
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    for r in rows:
        # Names come from sign-ups; a leading = + - @ would run as a formula in Excel.
        writer.writerow({k: "" if v is None else
                         ("'" + v if k != "phone" and isinstance(v, str) and re.match(r"[=+\-@]", v) else v)
                         for k, v in r.items()})
    return buf.getvalue()


@app.get("/organizer/hours")
def org_hours(c: Organizer) -> dict[str, Any]:
    with connect(c) as conn:
        by_volunteer = conn.execute("select * from public.hours_by_volunteer").fetchall()
        by_event = conn.execute("select * from public.hours_by_event").fetchall()
    return {"by_volunteer": by_volunteer, "by_event": by_event}


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    with psycopg.connect(_db_url()) as conn:
        return {"db_now": str(conn.execute("select now()").fetchone()[0])}
