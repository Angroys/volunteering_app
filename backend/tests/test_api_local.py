"""End-to-end API tests against a local Supabase stack.

    supabase start
    RELAY_LOCAL_STACK=1 .venv/bin/python -m pytest -q

Skipped otherwise. Connects to 127.0.0.1 only, never to the hosted project.
"""
import os
import subprocess
import json
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import httpx
import psycopg
import pytest

if not os.environ.get("RELAY_LOCAL_STACK"):
    pytest.skip("needs a local Supabase stack", allow_module_level=True)

AUTH = "http://127.0.0.1:54321/auth/v1"
DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
os.environ["SUPABASE_DB_URL"] = DB
os.environ["SUPABASE_JWKS_URL"] = f"{AUTH}/.well-known/jwks.json"
os.environ.pop("SUPABASE_JWT_SECRET", None)
os.environ |= {"VAPID_PUBLIC_KEY": "test-public", "VAPID_PRIVATE_KEY": "test-private", "PUSH_SECRET": "test-push-secret"}

from fastapi.testclient import TestClient  # noqa: E402

from app.api.main import app  # noqa: E402

api = TestClient(app)
TAG = uuid.uuid4().hex[:6]
PASSWORD = "Local-test-1234"


@pytest.fixture(scope="session")
def keys():
    out = subprocess.run(["supabase", "status", "-o", "json"], capture_output=True, text=True, cwd="..").stdout
    with psycopg.connect(DB, autocommit=True) as c:
        for name in ("pii_master", "qr_jwt_secret"):
            if not c.execute("select 1 from vault.secrets where name = %s", (name,)).fetchone():
                c.execute("select vault.create_secret(%s, %s)", (uuid.uuid4().hex * 2, name))
    return json.loads(out[out.index("{"):out.rindex("}") + 1])


@pytest.fixture(scope="session")
def user(keys):
    base = []  # a hidden event of the first organizer, so they see the people made after it

    def make(name, role=None, proven=True, **meta):
        email = f"{name}-{TAG}@example.com".lower()
        svc = {"apikey": keys["SERVICE_ROLE_KEY"], "Authorization": f"Bearer {keys['SERVICE_ROLE_KEY']}"}
        body = {"email": email, "password": PASSWORD, "email_confirm": True,
                "user_metadata": {"full_name": f"{name} Test", "consent": "true", **meta}}
        if role:
            body["app_metadata"] = {"role": role}
        r = httpx.post(f"{AUTH}/admin/users", headers=svc, json=body)
        assert r.status_code == 200, r.text
        if proven:  # as if they had opened the confirmation letter
            with psycopg.connect(DB) as c:
                c.execute("update auth.users set confirmation_sent_at = now() where email = %s", (email,))
        h, me = login(name)
        if role == "organizer" and not base:
            base.append(_base_event(email))
        elif role is None and base:
            _link(base[0], me["self"]["id"])
        return h, me

    def login(name):
        r = httpx.post(f"{AUTH}/token?grant_type=password", headers={"apikey": keys["ANON_KEY"]},
                       json={"email": f"{name}-{TAG}@example.com".lower(), "password": PASSWORD})
        assert r.status_code == 200, r.text
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        me = api.get("/me", headers=h)
        assert me.status_code == 200, me.text
        return h, me.json()
    make.login = login
    return make


def _base_event(email):
    return _db("""insert into public.events(slug, name, starts_at, ends_at, owner_user_id)
        select %s, %s, now() + interval '300 days', now() + interval '301 days', id from auth.users where email = %s
        returning id""", (f"base-{TAG}", f"Base {TAG}", email))[0][0]


def _link(event, vid):
    _db("insert into public.event_volunteers(event_id, volunteer_id) values (%s, %s) on conflict do nothing", (event, vid))


@pytest.fixture(scope="session")
def world(user):
    org, _ = user("Olga", "organizer")
    coord, coord_me = user("Costin", "coordinator")
    other, _ = user("Oleg", "coordinator")
    vol, vol_me = user("Vera")
    vol2, vol2_me = user("Vlad")
    now = datetime.now(ZoneInfo("Europe/Chisinau")).replace(tzinfo=None, second=0, microsecond=0)
    ev = api.post("/organizer/events", headers=org, json={
        "name": f"Cleanup {TAG}", "starts_on": str(now.date()), "ends_on": str(now.date() + timedelta(days=1))})
    assert ev.status_code == 200, ev.text
    shift = {"event_id": ev.json()["id"], "task": "Logistics", "min_headcount": 1, "max_headcount": 1,
             "starts_at": (now - timedelta(minutes=5)).isoformat(), "ends_at": (now + timedelta(hours=3)).isoformat(),
             "coordinator_id": coord_me["self"]["id"]}
    s = api.post("/organizer/shifts", headers=org, json=shift)
    assert s.status_code == 200, s.text
    assert api.post(f"/organizer/events/{ev.json()['id']}/publish", headers=org).status_code == 200
    return dict(org=org, coord=coord, other=other, vol=vol, vol2=vol2, vol_id=vol_me["self"]["id"],
                vol2_id=vol2_me["self"]["id"], coord_id=coord_me["self"]["id"],
                event=ev.json(), name=f"Cleanup {TAG}", shift=s.json()["id"], shift_body=shift, now=now)


def test_signin_required_and_roles(world):
    assert api.get("/schedule").status_code == 401
    for path in ("/organizer/volunteers", "/staff/access_requests", "/organizer/export.csv", "/organizer/hours"):
        assert api.get(path, headers=world["vol"]).status_code == 403
        assert api.get(path, headers=world["coord"]).status_code == 403
    assert api.get("/staff/roster", headers=world["vol"]).status_code == 403


def test_wall_clock_times_are_chisinau(world):
    ev = next(e for e in api.get("/schedule", headers=world["vol"]).json()["events"] if e["id"] == world["event"]["id"])
    start = datetime.fromisoformat(ev["shifts"][0]["starts_at"]).astimezone(ZoneInfo("Europe/Chisinau"))
    assert start.replace(tzinfo=None) == world["now"] - timedelta(minutes=5)


def test_register_message_checkin_flow(world):
    sid, vol, coord = world["shift"], world["vol"], world["coord"]
    # strangers can't message each other
    assert api.post("/me/messages", headers=vol, json={"to": world["coord_id"], "body": "hi"}).status_code == 403

    _join(world, vol, sid)
    assert api.post(f"/me/shifts/{sid}", headers=vol).status_code == 200  # idempotent
    full = api.post(f"/me/shifts/{sid}", headers=world["vol2"])
    assert full.status_code == 400 and "full" in full.json()["detail"]

    assert api.put(f"/me/shifts/{sid}/confirm", headers=vol, json={"coming": True}).status_code == 200
    assert api.get("/me/assignments", headers=vol).json()["assignments"][0]["confirmed_at"]

    assert api.post("/me/messages", headers=vol, json={"to": world["coord_id"], "body": "hi"}).status_code == 200
    inbox = api.get("/me/messages", headers=coord).json()["messages"]
    assert inbox[-1]["body"] == "hi" and inbox[-1]["mine"] is False
    assert api.get("/me/messages", headers=world["vol2"]).json()["messages"] == []

    assert api.post("/me/help", headers=vol, json={"shift_id": sid, "topic": "Ask for help"}).status_code == 200
    assert any(n["kind"] == "help" for n in api.get("/me/notifications", headers=coord).json()["notifications"])

    token = api.get("/me/qr", headers=vol).json()["token"]
    scan = {"token": token, "shift_id": sid}
    assert api.post("/coordinator/check_in", headers=vol, json=scan).status_code == 403
    assert api.post("/coordinator/check_in", headers=world["other"], json=scan).status_code == 400
    assert api.post("/coordinator/check_in", headers=coord, json=scan | {"token": "x.y.z"}).status_code == 400
    assert api.post("/coordinator/check_out", headers=coord, json=scan).status_code == 400  # not in yet
    r = api.post("/coordinator/check_in", headers=coord, json=scan)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "present" and r.json()["already"] is False and r.json()["name"] == "Vera T."
    assert api.post("/coordinator/check_in", headers=coord, json=scan).json()["already"] is True
    # manual marking works on a full shift
    assert api.post("/coordinator/mark_attendance", headers=coord, json={
        "volunteer_id": world["vol_id"], "shift_id": sid, "status": "present"}).status_code == 200
    r = api.post("/coordinator/check_out", headers=coord, json=scan)
    assert r.status_code == 200 and r.json()["checked_out_at"]

    assert [x["volunteer_id"] for x in api.get("/staff/roster", headers=coord).json()["roster"]] == [world["vol_id"]]
    assert api.get("/staff/roster", headers=world["other"]).json()["roster"] == []
    csv = api.get("/organizer/export.csv", headers=world["org"], params={"event": world["name"]}).text
    assert "Vera" in csv and f"vera-{TAG}@example.com" in csv


def test_attendance_by_hand(world):
    sid, coord = world["shift"], world["coord"]
    def mark(m, who=coord, vid=world["vol_id"]):
        return api.post("/coordinator/mark", headers=who, json={"volunteer_id": vid, "shift_id": sid, "mark": m})
    def row():
        return next(r for r in api.get("/staff/roster", headers=coord).json()["roster"] if r["volunteer_id"] == world["vol_id"])
    assert row()["checked_out_at"]
    assert mark("undo", world["vol"]).status_code == 403
    assert mark("undo", world["other"]).status_code == 400
    assert mark("undo").status_code == 200 and row()["checked_in_at"] and not row()["checked_out_at"]
    assert mark("absent").status_code == 400
    assert mark("undo").status_code == 200 and not row()["checked_in_at"]
    assert mark("out").status_code == 400
    assert mark("absent").status_code == 200 and row()["status"] == "absent"
    assert mark("undo").status_code == 200 and row()["status"] == "planned"
    assert mark("in").status_code == 200 and row()["checked_in_at"]
    assert mark("out").status_code == 200 and row()["checked_out_at"]


def test_notifications_are_private(world):
    r = api.post("/coordinator/announce", headers=world["coord"], json={"title": "Stay 30 min", "shift_id": world["shift"]})
    assert r.status_code == 200 and r.json()["notified"] == 1
    assert any(n["title"] == "Stay 30 min" for n in api.get("/me/notifications", headers=world["vol"]).json()["notifications"])
    assert not any(n["title"] == "Stay 30 min" for n in api.get("/me/notifications", headers=world["vol2"]).json()["notifications"])
    assert api.post("/coordinator/announce", headers=world["other"], json={"title": "x", "shift_id": world["shift"]}).status_code == 400
    assert api.post("/me/notifications/read", headers=world["vol"]).status_code == 200
    assert all(n["read_at"] for n in api.get("/me/notifications", headers=world["vol"]).json()["notifications"])


def test_invite_then_accept(world):
    body = world["shift_body"] | {"task": "Info point", "max_headcount": 5, "coordinator_id": world["coord_id"],
                                  "starts_at": (world["now"] + timedelta(hours=4)).isoformat(),
                                  "ends_at": (world["now"] + timedelta(hours=6)).isoformat()}
    sid = api.post("/organizer/shifts", headers=world["org"], json=body).json()["id"]
    with psycopg.connect(DB) as conn:  # a coordinator picks from the people of that event
        conn.execute("insert into public.event_volunteers(event_id, volunteer_id) values (%s, %s) on conflict do nothing",
                     (world["event"]["id"], world["vol2_id"]))
    c = api.get(f"/staff/shifts/{sid}/candidates", headers=world["coord"])
    assert c.status_code == 200, c.text
    ids = {x["id"] for x in c.json()["candidates"]}
    assert world["vol2_id"] in ids and world["coord_id"] not in ids
    assert api.get(f"/staff/shifts/{sid}/candidates", headers=world["other"]).status_code == 400
    assert api.post(f"/staff/shifts/{sid}/invites", headers=world["coord"],
                    json={"volunteer_ids": [world["vol2_id"]]}).json() == {"sent": 1}
    assert api.get(f"/staff/shifts/{sid}/invites", headers=world["coord"]).json()["invites"][0]["status"] == "pending"
    assert api.post(f"/me/shifts/{sid}", headers=world["vol2"]).status_code == 200
    assert api.get(f"/staff/shifts/{sid}/invites", headers=world["coord"]).json()["invites"][0]["status"] == "accepted"
    r = api.post(f"/staff/shifts/{sid}/assign", headers=world["org"], json={"volunteer_id": world["vol_id"]})
    assert r.status_code == 200, r.text


def test_publish_controls_public_view(world):
    slug = world["event"]["slug"]
    assert api.delete(f"/organizer/events/{world['event']['id']}/publish", headers=world["org"]).status_code == 200
    assert api.get(f"/public/events/{slug}").status_code == 404
    assert api.get("/public/schedule", params={"event": world["name"]}).json()["shifts"] == []
    assert api.post(f"/organizer/events/{world['event']['id']}/publish", headers=world["vol"]).status_code == 403
    assert api.post(f"/organizer/events/{world['event']['id']}/publish", headers=world["org"]).status_code == 200
    ev = api.get(f"/public/events/{slug}").json()
    assert "Vera T." in ev["shifts"][0]["volunteers"] and "coordinator" not in ev["shifts"][0]
    assert any(e["slug"] == slug for e in api.get("/public/events").json()["events"])


def test_access_requests(world, user):
    _, me = user("Cora", requested_role="coordinator", organization="Green")
    assert me["role"] == "volunteer" and me["access_request"]["status"] == "pending"
    boss, me2 = user("Boris", requested_role="organizer", organization="Food Bank")
    seen = api.get("/staff/access_requests", headers=world["org"]).json()["requests"]
    assert {r["role"] for r in seen} == {"coordinator"}  # organizers never see organizer requests
    with psycopg.connect(DB) as c:
        boris = c.execute("select id from access_requests where email like 'boris%%' and email like %s", (f"%{TAG}%",)).fetchone()[0]
    assert api.post(f"/staff/access_requests/{boris}", headers=world["org"], json={"approve": True}).status_code == 400
    mine = next(r for r in seen if TAG in r["email"])
    assert api.post(f"/staff/access_requests/{mine['id']}", headers=world["org"], json={"approve": True}).status_code == 200
    assert user.login("Cora")[1]["role"] == "coordinator"
    assert user.login("Boris")[1]["role"] == "volunteer"


def test_import_then_link_and_auto_assign(world, user):
    org = world["org"]
    tomorrow = str((world["now"] + timedelta(days=30)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Fair {TAG}", "starts_on": tomorrow, "ends_on": tomorrow}).json()
    people = ("Nume Prenume,Email,Telefon,Disponibilitate\n"
              f"Moraru Ana,ana-{TAG}@example.com,,toată ziua\nRusu Ion,ion-{TAG}@example.com,,poate\n").encode()
    files = [("files", ("voluntari.csv", people, "text/csv"))]
    p = api.post("/organizer/import/preview", headers=org, files=files)
    assert p.status_code == 200, p.text
    assert p.json()["volunteers"] == 2
    assert api.post("/organizer/import", headers=org, files=files, data={"event_id": ev["id"]}).status_code == 422
    r = api.post("/organizer/import", headers=org, files=files, data={"event_id": ev["id"], "consent": "true"})
    assert r.status_code == 200, r.text

    _, ana = user("Ana")  # signs up with the imported email, gets the imported record
    assert ana["self"]["last_name"] == "Moraru"

    s = api.post("/organizer/shifts", headers=org, json={
        "event_id": ev["id"], "task": "Setup", "min_headcount": 1, "max_headcount": 3,
        "starts_at": f"{tomorrow}T09:00", "ends_at": f"{tomorrow}T12:00"})
    assert s.status_code == 200
    dry = api.post("/organizer/assign", headers=org, json={"event": f"Fair {TAG}", "dry_run": True})
    assert dry.status_code == 200, dry.text
    assert ana["self"]["id"] in [a["volunteer_id"] for a in dry.json()["assigned"]]
    real = api.post("/organizer/assign", headers=org, json={"event": f"Fair {TAG}"})
    assert real.json()["count"] == dry.json()["count"]  # nothing was kept by the dry run


def test_imported_shifts_land_on_the_event_day(world):
    org = world["org"]
    day = str((world["now"] + timedelta(days=60)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Hall {TAG}", "starts_on": day, "ends_on": day}).json()
    sheet = "Sala,Activitate,Ora,Nr voluntari\nA1,Registration,09:00 - 13:00,2-4\n".encode()
    r = api.post("/organizer/import", headers=org, files=[("files", ("ture.csv", sheet, "text/csv"))],
                 data={"event_id": ev["id"], "consent": "true"})
    assert r.status_code == 200, r.text
    got = next(e for e in api.get("/schedule", headers=org).json()["events"] if e["id"] == ev["id"])["shifts"]
    assert len(got) == 1
    start = datetime.fromisoformat(got[0]["starts_at"]).astimezone(ZoneInfo("Europe/Chisinau"))
    assert (str(start.date()), start.hour) == (day, 9)


def test_browser_roles_cannot_reach_secrets(world):
    for role in ("anon", "authenticated"):
        for call in ("app_pii_key()", "app_qr_jwt_secret()", "app_qr_issue(gen_random_uuid())",
                     "record_consent('x','y',now())", "gdpr_retention_sweep()"):
            with psycopg.connect(DB) as c, pytest.raises(psycopg.errors.InsufficientPrivilege):
                c.execute(f"set local role {role}")
                c.execute(f"select {call}")


def _as(conn, claims, sql, args=()):
    conn.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
    conn.execute("set local role authenticated")
    return conn.execute(sql, args).fetchall()


def _claims(name, role, aal="aal1"):
    with psycopg.connect(DB) as c:
        uid = c.execute("select id from auth.users where email = %s", (f"{name}-{TAG}@example.com".lower(),)).fetchone()[0]
    return {"sub": str(uid), "role": "authenticated", "aal": aal, "app_metadata": {"role": role}}


def test_coordinator_cannot_read_email_or_age(world):
    claims = _claims("Costin", "coordinator")
    for rel in ("volunteers", "volunteers_organizer"):
        with psycopg.connect(DB) as c:
            assert _as(c, claims, f"select id from public.{rel} where id = %s", (world["vol_id"],)) == []
    with psycopg.connect(DB) as c:
        rows = _as(c, claims, "select * from public.volunteers_coordinator where id = %s", (world["vol_id"],))
        assert len(rows) == 1  # still sees their own team by name
    with psycopg.connect(DB) as c:
        assert _as(c, _claims("Oleg", "coordinator"), "select id from public.volunteers_coordinator") == []


def test_admin_role_needs_second_factor(world, user):
    user("Cezar", "coordinator")
    for aal, role in (("aal1", "volunteer"), ("aal2", "admin")):
        with psycopg.connect(DB) as c:
            assert _as(c, _claims("Cezar", "admin", aal), "select public.app_role()") == [(role,)]


def test_shift_past_midnight_does_not_fit_a_day_slot():
    q = "select public.availability_covers('[{\"weekday\":-1,\"start\":\"10:00\",\"end\":\"22:00\"}]', %s, %s)"
    with psycopg.connect(DB) as c:
        fits = lambda a, b: c.execute(q, (a, b)).fetchone()[0]  # noqa: E731
        assert fits("2026-12-19 10:00+02", "2026-12-19 22:00+02")
        assert not fits("2026-12-19 10:00+02", "2026-12-19 22:30+02")
        assert not fits("2026-12-19 21:00+02", "2026-12-20 01:00+02")
        assert not fits("2026-12-19 18:00+02", "2026-12-20 00:00+02")


def test_reimport_keeps_reviewed_times_and_skips_full_shifts(world):
    org, day = world["org"], str((world["now"] + timedelta(days=90)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Gala {TAG}", "starts_on": day, "ends_on": day}).json()
    rows = "".join(f"Pop Dan{i},dan{i}-{TAG}@example.com,poate,A1,Registration,09:00 - 13:00,1-2\n" for i in range(3))
    files = [("files", ("gala.csv", ("Nume,Email,Disponibilitate,Sala,Activitate,Ora,Necesar\n" + rows).encode(), "text/csv"))]
    data = {"event_id": ev["id"], "consent": "true"}
    assert api.post("/organizer/import", headers=org, files=files, data=data).status_code == 200
    mine = lambda: next(v for v in api.get("/organizer/volunteers", headers=org).json()["volunteers"]  # noqa: E731
                        if v["email"] == f"dan0-{TAG}@example.com")
    slot = [{"weekday": 5, "start": "09:00", "end": "12:00"}]
    assert api.put(f"/organizer/volunteers/{mine()['id']}/availability", headers=org, json=slot).status_code == 200
    assert api.post("/organizer/import", headers=org, files=files, data=data).status_code == 200
    assert mine()["availability"] == slot
    shift = next(e for e in api.get("/schedule", headers=org).json()["events"] if e["id"] == ev["id"])["shifts"][0]
    assert shift["max"] is None or len(shift["volunteers"]) <= shift["max"]


def test_deleted_account_gets_a_clear_answer(user):
    gone, me = user("Gone")
    with psycopg.connect(DB, autocommit=True) as c:
        c.execute("update volunteers set deleted_at = now() where id = %s", (me["self"]["id"],))
    r = api.get("/me", headers=gone)
    assert r.status_code == 410 and "deleted" in r.json()["detail"]


def _event(world, name, days=20, publish=True, **extra):
    day = str((world["now"] + timedelta(days=days)).date())
    ev = api.post("/organizer/events", headers=world["org"],
                  json={"name": f"{name} {TAG}", "starts_on": day, "ends_on": day, **extra})
    assert ev.status_code == 200, ev.text
    if publish:
        api.post(f"/organizer/events/{ev.json()['id']}/publish", headers=world["org"])
    return ev.json()["id"], day


def _shift(world, ev, day, task, a, b, cap=3, **extra):
    r = api.post("/organizer/shifts", headers=world["org"], json={
        "event_id": ev, "task": task, "min_headcount": 1, "max_headcount": cap,
        "starts_at": f"{day}T{a}", "ends_at": f"{day}T{b}", "coordinator_id": world["coord_id"], **extra})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def _join(world, h, shift):
    """Sign up, and have the organizer approve when it is the first time on the event."""
    r = api.post(f"/me/shifts/{shift}", headers=h)
    assert r.status_code == 200, r.text
    if r.json()["status"] == "requested":
        me = api.get("/me", headers=h).json()["email"]
        j = next(j for j in api.get("/organizer/joins", headers=world["org"]).json()["waiting"] if j["shift_id"] == shift and j["email"] == me)
        assert api.post(f"/organizer/joins/{j['id']}", headers=world["org"], json={"approve": True}).status_code == 200
    assert shift in _mine(h)


def _mine(h):
    return {a["shift_id"] for a in api.get("/me/assignments", headers=h).json()["assignments"]}


def test_drafts_are_hidden_from_volunteers(world):
    ev, day = _event(world, "Draft", publish=False)
    sid = _shift(world, ev, day, "Setup", "09:00", "10:00")
    seen = lambda h: ev in [e["id"] for e in api.get("/schedule", headers=h).json()["events"]]  # noqa: E731
    assert not seen(world["vol"]) and seen(world["org"]) and seen(world["coord"])
    assert api.post(f"/me/shifts/{sid}", headers=world["vol"]).status_code == 400
    api.post(f"/staff/shifts/{sid}/invites", headers=world["org"], json={"volunteer_ids": [world["vol_id"]]})
    assert seen(world["vol"]) and not seen(world["vol2"])


def test_profile_and_age_limit(world, user):
    ev, day = _event(world, "Adults", min_age=18)
    sid = _shift(world, ev, day, "Bar", "18:00", "20:00")
    h, me = user("Tudor", age="16", availability=[{"weekday": 5, "start": "09:00", "end": "12:00"},
                                                  {"weekday": 9, "start": "x", "end": "y"}])
    assert me["self"]["age"] == 16 and len(me["self"]["availability"]) == 1  # the broken slot is dropped
    r = api.post(f"/me/shifts/{sid}", headers=h)
    assert r.status_code == 400 and "too young" in r.json()["detail"]
    assert api.post(f"/staff/shifts/{sid}/assign", headers=world["org"],
                    json={"volunteer_id": me["self"]["id"]}).status_code == 400
    ids = [x["id"] for x in api.get(f"/staff/shifts/{sid}/candidates", headers=world["org"]).json()["candidates"]]
    assert me["self"]["id"] not in ids

    body = {"first_name": "Tudor", "last_name": "Nou", "phone": "068 490 439", "age": 19,
            "availability": [{"weekday": -1, "start": "08:00", "end": "21:00"}]}
    assert api.put("/me/profile", headers=h, json=body | {"phone": "12"}).status_code == 422
    assert api.put("/me/profile", headers=h, json=body).status_code == 200
    me = api.get("/me", headers=h).json()["self"]
    assert (me["last_name"], me["phone_e164"], me["age"]) == ("Nou", "+37368490439", 19)
    assert api.post(f"/me/shifts/{sid}", headers=h).status_code == 200
    r = api.post(f"/me/shifts/{sid}", headers=world["vol"])
    assert r.status_code == 400 and "add your age" in r.json()["detail"]


def test_leave_a_shift(world):
    ev, day = _event(world, "Leave")
    sid = _shift(world, ev, day, "Tents", "09:00", "10:00")
    _join(world, world["vol"], sid)
    assert api.delete(f"/me/shifts/{sid}", headers=world["vol"]).status_code == 200
    assert sid not in _mine(world["vol"])
    assert any(n["kind"] == "left" for n in api.get("/me/notifications", headers=world["coord"]).json()["notifications"])
    assert api.delete(f"/me/shifts/{sid}", headers=world["vol"]).status_code == 400


def test_swap(world, user):
    ev, day = _event(world, "Swap")
    a, b = _shift(world, ev, day, "Early", "09:00", "11:00", cap=1), _shift(world, ev, day, "Late", "15:00", "17:00", cap=1)
    one, two = world["vol"], world["vol2"]
    third, _ = user("Tania")
    _join(world, one, a)
    _join(world, two, b)
    assert [p["id"] for p in api.get(f"/shifts/{b}/partners", headers=one).json()["partners"]] == [world["vol2_id"]]
    offer = {"from_shift": a, "to_shift": b, "partner": world["vol2_id"]}
    assert api.post("/me/swaps", headers=third, json=offer).status_code == 400  # not on the shift
    swap = api.post("/me/swaps", headers=one, json=offer).json()["id"]
    assert api.post("/me/swaps", headers=one, json=offer).status_code == 400  # one at a time
    assert api.get("/me/swaps", headers=third).json()["swaps"] == []
    for wrong in (third, one):
        assert api.post(f"/me/swaps/{swap}", headers=wrong, json={"accept": True}).status_code == 400
    assert api.delete(f"/me/swaps/{swap}", headers=two).status_code == 400
    assert api.get("/me/swaps", headers=two).json()["swaps"][0]["mine"] is False
    assert api.post(f"/me/swaps/{swap}", headers=two, json={"accept": True}).status_code == 200
    assert b in _mine(one) and a not in _mine(one) and a in _mine(two) and b not in _mine(two)
    assert api.post(f"/me/swaps/{swap}", headers=two, json={"accept": True}).status_code == 400

    # an open offer, taken back, then one that clashes with another shift
    swap = api.post("/me/swaps", headers=one, json={"from_shift": b, "to_shift": a}).json()["id"]
    assert [s["id"] for s in api.get("/me/swaps", headers=two).json()["swaps"] if s["status"] == "pending"] == [swap]
    assert api.delete(f"/me/swaps/{swap}", headers=one).status_code == 200
    clash = _shift(world, ev, day, "Clash", "15:30", "16:00")
    assert api.post(f"/me/shifts/{clash}", headers=two).status_code == 200
    swap = api.post("/me/swaps", headers=one, json={"from_shift": b, "to_shift": a}).json()["id"]
    r = api.post(f"/me/swaps/{swap}", headers=two, json={"accept": True})
    assert r.status_code == 400 and "clashes" in r.json()["detail"]
    assert b in _mine(one) and a in _mine(two)  # nobody lost a shift


def test_edit_and_delete_event(world):
    org = world["org"]
    ev, day = _event(world, "Edit")
    sid, other = _shift(world, ev, day, "One", "09:00", "10:00"), _shift(world, ev, day, "Two", "11:00", "12:00")
    _join(world, world["vol"], sid)
    body = {"name": f"Renamed {TAG}", "starts_on": day, "ends_on": day, "image": "/images/food-drive.png"}
    assert api.put(f"/organizer/events/{ev}", headers=world["vol"], json=body).status_code == 403
    assert api.put(f"/organizer/events/{ev}", headers=org, json=body | {"name": world["name"]}).status_code == 409
    assert api.put(f"/organizer/events/{ev}", headers=org, json=body | {"image": "https://evil.example/x"}).status_code == 422
    assert api.put(f"/organizer/events/{ev}", headers=org, json=body).status_code == 200
    with psycopg.connect(DB) as c:
        assert c.execute("select distinct event from shifts where event_id = %s", (ev,)).fetchall() == [(body["name"],)]
    assert api.delete(f"/organizer/shifts/{other}", headers=world["coord"]).status_code == 403
    assert api.delete(f"/organizer/shifts/{other}", headers=org).status_code == 200
    assert api.delete(f"/organizer/events/{ev}", headers=org).status_code == 200
    assert sid not in _mine(world["vol"])
    assert any(n["kind"] == "cancelled" for n in api.get("/me/notifications", headers=world["vol"]).json()["notifications"])
    with psycopg.connect(DB, autocommit=True) as c:  # hours are never erased by a delete
        c.execute("update assignments set checked_in_at = now() where shift_id = %s", (world["shift"],))
        if c.execute("select 1 from assignments where shift_id = %s", (world["shift"],)).fetchone():
            assert api.delete(f"/organizer/events/{world['event']['id']}", headers=org).status_code == 400


def test_event_photo(world):
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 50
    up = lambda data, h: api.post("/organizer/images", headers=h, files={"file": ("a.png", data, "image/png")})  # noqa: E731
    assert up(png, world["vol"]).status_code == 403
    assert up(b"<svg onload=alert(1)>", world["org"]).status_code == 422
    r = api.get(up(png, world["org"]).json()["path"])
    assert r.content == png and r.headers["content-type"] == "image/png"


def test_event_gallery(world):
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 50
    two = [api.post("/organizer/images", headers=world["org"], files={"file": ("a.png", png, "image/png")}).json()["path"]
           for _ in range(2)]
    body = {"name": "Gallery", "starts_on": "2027-05-01", "ends_on": "2027-05-01"}
    ev = api.post("/organizer/events", headers=world["org"], json=body | {"photos": two}).json()["id"]
    shown = lambda: next(e for e in api.get("/schedule", headers=world["org"]).json()["events"] if e["id"] == ev)["photos"]  # noqa: E731
    put = lambda **x: api.put(f"/organizer/events/{ev}", headers=world["org"], json=body | x).status_code  # noqa: E731
    assert shown() == two
    assert put() == 200 and shown() == two  # an app from before photos doesn't erase them
    assert put(photos=two[:1]) == 200 and shown() == two[:1]
    assert put(photos=two * 5) == 422 and put(photos=["https://example.com/a.png"]) == 422
    assert put(photos=[]) == 200 and shown() == []


def test_export_and_delete_account(world, user):
    ev, day = _event(world, "Bye")
    sid = _shift(world, ev, day, "Tents", "09:00", "10:00")
    h, me = user("Dora")
    _join(world, h, sid)
    data = api.get("/me/export", headers=h).json()
    assert data["volunteer"]["email"] == f"dora-{TAG}@example.com" and len(data["assignments"]) == 1
    assert api.delete("/me", headers=h).status_code == 200
    with psycopg.connect(DB) as c:
        assert c.execute("select 1 from auth.users where email = %s", (f"dora-{TAG}@example.com",)).fetchone() is None
        assert c.execute("select first_name, email_enc from volunteers where id = %s", (me["self"]["id"],)).fetchone() == ("Deleted volunteer", None)
        assert c.execute("select 1 from assignments where shift_id = %s", (sid,)).fetchone() is None
    assert api.get("/me", headers=h).status_code >= 400


def _befriend(a, b, email):
    assert api.post("/me/friends", headers=a, json={"who": email}).status_code == 200
    ask = next(f for f in api.get("/me/friends", headers=b).json()["friends"] if f["status"] == "pending")
    assert api.post(f"/me/friends/{ask['id']}", headers=b, json={"accept": True}).status_code == 200


def _db(sql, args=()):
    with psycopg.connect(DB) as c:
        cur = c.execute(sql, args)
        return cur.fetchall() if cur.description else None


def _titles(h, lang="en"):
    return [n["title"] for n in api.get(f"/me/notifications?lang={lang}", headers=h).json()["notifications"]]


def _handover(ev, shift, h):
    s = next(s for e in api.get("/schedule", headers=h).json()["events"] for s in e["shifts"] if s["id"] == shift)
    a, b = (datetime.fromisoformat(s[k]) for k in ("starts_at", "ends_at"))
    return s, (a + (b - a) / 2).isoformat()


def test_friends(world, user):
    ev, day = _event(world, "Friends")
    s = _shift(world, ev, day, "Paint", "09:00", "11:00")
    (fay, fay_me), (gil, gil_me), (hue, _) = user("Fay"), user("Gil"), user("Hue")
    friends = lambda h: api.get("/me/friends", headers=h).json()["friends"]  # noqa: E731
    known = api.post("/me/friends", headers=fay, json={"who": f"GIL-{TAG}@example.com"})
    unknown = api.post("/me/friends", headers=fay, json={"who": "nobody@example.com"})
    assert known.status_code == unknown.status_code == 200 and known.json() == unknown.json()
    assert friends(fay) == []  # a waiting request would tell that the account exists
    assert [(f["name"], f["status"]) for f in friends(gil)] == [("Fay T.", "pending")]
    assert "Fay T. хочет добавить вас в друзья" in _titles(gil, "ru")
    fid = fay_me["self"]["id"]
    assert api.post(f"/me/friends/{fid}", headers=hue, json={"accept": True}).status_code == 400
    assert api.post("/me/messages", headers=gil, json={"to": fid, "body": "hi"}).status_code == 403
    assert api.post(f"/me/friends/{fid}", headers=gil, json={"accept": True}).status_code == 200
    assert "Gil T. accepted your friend request" in _titles(fay)

    _join(world, gil, s)
    assert [x["shift_id"] for x in friends(fay)[0]["shifts"]] == [s]
    assert api.put("/me/settings", headers=gil, json={"share_events": False}).status_code == 200
    assert friends(fay)[0]["shifts"] == [] and friends(fay)[0]["shares"] is False
    assert api.post("/me/messages", headers=gil, json={"to": fid, "body": "hi"}).status_code == 200

    # by name: only people on the same events
    r = api.post("/me/friends", headers=hue, json={"who": "Gil Test"})
    assert r.status_code == 400 and "nobody with that name" in r.json()["detail"]
    _join(world, hue, s)
    assert api.post("/me/friends", headers=hue, json={"who": "gil test"}).status_code == 200
    hid = next(f["id"] for f in friends(gil) if f["status"] == "pending")
    api.post(f"/me/friends/{hid}", headers=gil, json={"accept": False})
    before = len(_titles(gil))
    assert api.post("/me/friends", headers=hue, json={"who": "gil test"}).status_code == 200  # silently ignored
    assert len(_titles(gil)) == before and len(friends(gil)) == 1

    assert api.delete(f"/me/friends/{fid}", headers=gil).status_code == 200
    assert friends(fay) == [] and friends(gil) == []


def test_split_a_shift(world, user):
    ev, day = _event(world, "Split")
    s = _shift(world, ev, day, "Desk", "09:00", "13:00", cap=1)
    (ivy, ivy_me), (jon, jon_me), (kim, _) = user("Ivy"), user("Jon"), user("Kim")
    jid = jon_me["self"]["id"]
    _join(world, ivy, s)
    sch, mid = _handover(ev, s, ivy)
    ask = {"shift_id": s, "partner": jid, "handover_at": mid}
    r = api.post("/me/splits", headers=ivy, json=ask)
    assert r.status_code == 400 and "can't be split" in r.json()["detail"]
    with psycopg.connect(DB) as c:
        c.execute("update public.shifts set allow_split = true where id = %s", (s,))
    _befriend(ivy, jon, f"jon-{TAG}@example.com")
    assert api.get(f"/shifts/{s}/split_partners", headers=ivy).json()["partners"] == []
    assert api.post("/me/splits", headers=ivy, json=ask).status_code == 400  # a friend, but not let onto the event
    _join(world, jon, _shift(world, ev, day, "Evening", "18:00", "19:00"))
    assert [p["id"] for p in api.get(f"/shifts/{s}/split_partners", headers=ivy).json()["partners"]] == [jid]
    assert api.post("/me/splits", headers=ivy, json=ask | {"handover_at": sch["starts_at"]}).status_code == 400
    split = api.post("/me/splits", headers=ivy, json=ask).json()["id"]
    assert api.post("/me/splits", headers=ivy, json=ask).status_code == 400  # one at a time
    for wrong in (ivy, kim):
        assert api.post(f"/me/splits/{split}", headers=wrong, json={"accept": True}).status_code == 400
    assert api.get("/me/splits", headers=jon).json()["splits"][0]["mine"] is False
    assert api.post(f"/me/splits/{split}", headers=jon, json={"accept": True}).status_code == 200

    # two people, one place
    sch, _ = _handover(ev, s, ivy)
    assert len(sch["volunteers"]) == 2 and sch["taken"] == 1
    assert api.post(f"/me/shifts/{s}", headers=kim).status_code == 400
    mine = lambda h: next(a for a in api.get("/me/assignments", headers=h).json()["assignments"] if a["shift_id"] == s)  # noqa: E731
    same = lambda a, b: datetime.fromisoformat(a) == datetime.fromisoformat(b)  # noqa: E731
    assert same(mine(ivy)["covers_to"], mid) and same(mine(jon)["covers_from"], mid)
    assert "Handover in 15 minutes" not in _titles(jon)  # queued for the day itself

    # moving the shift an hour later moves the handover with it
    with psycopg.connect(DB) as c:
        c.execute("update public.shifts set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = %s", (s,))
        at = c.execute("select min(send_at), max(send_at) from public.notifications where shift_id = %s and kind = 'handover'", (s,)).fetchone()
    later = datetime.fromisoformat(mid) + timedelta(hours=1)
    assert datetime.fromisoformat(mine(jon)["covers_from"]) == later and at == (later - timedelta(minutes=15),) * 2

    # a shared spot can't be traded
    other = _shift(world, ev, day, "Other", "15:00", "16:00")
    r = api.post("/me/swaps", headers=ivy, json={"from_shift": s, "to_shift": other})
    assert r.status_code == 400 and "share this shift" in r.json()["detail"]

    # the first one leaves: the second has all of it, and still one place is taken
    assert api.delete(f"/me/shifts/{s}", headers=ivy).status_code == 200
    assert mine(jon)["covers_from"] is None and _handover(ev, s, jon)[0]["taken"] == 1
    assert "Your split partner left, you have the whole shift again" in _titles(jon)
    assert api.delete(f"/organizer/events/{ev}", headers=world["org"]).status_code == 200


def test_split_partner_is_on_time_at_the_handover(world, user):
    """The second half starts late in the shift, which must not count as being late."""
    (lea, lea_me), (mo, mo_me) = user("Lea"), user("Mo")
    now = world["now"]
    ev, _ = _event(world, "Late")
    s = api.post("/organizer/shifts", headers=world["org"], json=world["shift_body"] | {
        "event_id": ev, "starts_at": (now - timedelta(hours=2)).isoformat(), "max_headcount": 1}).json()["id"]
    with psycopg.connect(DB) as c:
        c.execute("insert into public.assignments(shift_id, volunteer_id, covers_to) values (%s, %s, now())", (s, lea_me["self"]["id"]))
        c.execute("insert into public.assignments(shift_id, volunteer_id, split_with, covers_from) values (%s, %s, %s, now())",
                  (s, mo_me["self"]["id"], lea_me["self"]["id"]))
    for h, want in ((mo, "present"), (lea, "late")):
        token = api.get("/me/qr", headers=h).json()["token"]
        r = api.post("/coordinator/check_in", headers=world["coord"], json={"token": token, "shift_id": s})
        assert r.status_code == 200 and r.json()["status"] == want, r.text


def test_choices_mute_notifications(world, user):
    nia, nia_me = user("Nia")
    api.put("/me/settings", headers=nia, json={"notify_off": ["spots"], "lang": "ro"})
    assert api.get("/me", headers=nia).json()["settings"] == {"lang": "ro", "notify_off": ["spots"], "share_events": True}
    ev, day = _event(world, "Mute")
    s = _shift(world, ev, day, "Mop", "09:00", "10:00")
    nid = nia_me["self"]["id"]
    assert api.post(f"/staff/shifts/{s}/invites", headers=world["org"], json={"volunteer_ids": [nid]}).json() == {"sent": 1}
    assert _titles(nia) == []
    assert [i["status"] for i in api.get(f"/staff/shifts/{s}/invites", headers=world["org"]).json()["invites"]] == ["pending"]
    api.post(f"/staff/shifts/{s}/assign", headers=world["org"], json={"volunteer_id": nid})
    assert _titles(nia, "ro") == [f"Ai fost alocat: Mute {TAG}"]  # this one has no switch


def test_staff_notices(world, user):
    org, coord = world["org"], world["coord"]
    user("Otto", requested_role="coordinator")
    assert "New access request: Otto Test" in _titles(org)
    tomorrow = world["now"] + timedelta(hours=30)
    ev = api.post("/organizer/events", headers=org, json={
        "name": f"Short {TAG}", "starts_on": str(tomorrow.date()), "ends_on": str(tomorrow.date())}).json()
    api.post(f"/organizer/events/{ev['id']}/publish", headers=org)
    api.post("/organizer/shifts", headers=org, json=world["shift_body"] | {
        "event_id": ev["id"], "starts_at": tomorrow.isoformat(), "ends_at": (tomorrow + timedelta(hours=1)).isoformat()})
    assert f"You run a shift: Short {TAG}" in _titles(coord)
    for _ in range(2):
        with psycopg.connect(DB) as c:
            c.execute("select public.queue_shift_reminders()")
    assert _titles(org).count(f"Not enough people: Short {TAG}") == 1
    with psycopg.connect(DB) as c:
        assert c.execute("select count(*) from public.notifications where title = %s and volunteer_id = %s",
                         (f"Shift tomorrow: Short {TAG}", world["coord_id"])).fetchone() == (1,)


def test_push(world, user, monkeypatch):
    from app.notify import push
    from pywebpush import WebPushException
    sent = []

    def fake(sub, data, **kw):
        sent.append((sub["endpoint"], json.loads(data)))
        if "dead" in sub["endpoint"]:
            raise WebPushException("gone", response=httpx.Response(410))
    monkeypatch.setattr(push, "webpush", fake)
    pia, pia_me = user("Pia")
    api.put("/me/settings", headers=pia, json={"lang": "ru"})
    good, dead = (f"https://fcm.googleapis.com/fcm/send/{x}-{TAG}" for x in ("good", "dead"))
    keys = {"p256dh": "k", "auth": "a"}
    for bad in ("https://evil.example/x", "http://fcm.googleapis.com/x", "https://evil.example/fcm.googleapis.com/",
                "https://fcm.googleapis.com.evil.example/", "https://user@evilgoogleapis.com/", "https://storage.googleapis.com/x"):
        assert api.post("/me/push", headers=pia, json={"endpoint": bad, **keys}).status_code == 422, bad
    for e in (good, dead):
        assert api.post("/me/push", headers=pia, json={"endpoint": e, **keys}).status_code == 200
    ev, day = _event(world, "Push")
    s = _shift(world, ev, day, "Ring", "09:00", "10:00")
    api.post(f"/staff/shifts/{s}/assign", headers=world["org"], json={"volunteer_id": pia_me["self"]["id"]})

    assert api.post("/internal/push").status_code == 404
    assert api.post("/internal/push", headers={"X-Push-Secret": "nope"}).status_code == 404
    go = lambda: api.post("/internal/push", headers={"X-Push-Secret": "test-push-secret"})  # noqa: E731
    assert go().json()["push"] == {"sent": 1, "gone": 1, "failed": 0}
    assert dict(sent)[good] == {"title": f"Вас назначили: Push {TAG}", "body": "Ring", "url": "/volunteer/notifications"}
    assert go().json()["push"] == {"sent": 0, "gone": 0, "failed": 0}  # once only
    with psycopg.connect(DB) as c:
        assert c.execute("select endpoint from public.push_subscriptions where volunteer_id = %s", (pia_me["self"]["id"],)).fetchall() == [(good,)]
    api.post("/me/push/off", headers=pia, json={"endpoint": good})
    api.post(f"/staff/shifts/{s}/invites", headers=world["org"], json={"volunteer_ids": [pia_me["self"]["id"]]})
    assert go().json()["push"] == {"sent": 0, "gone": 0, "failed": 0}


def test_database_wakes_the_push_endpoint(world, user):
    quin, quin_me = user("Quin")
    api.post("/me/push", headers=quin, json={"endpoint": f"https://fcm.googleapis.com/q-{TAG}", "p256dh": "k", "auth": "a"})
    with psycopg.connect(DB) as c:  # rolled back at the end
        c.execute("delete from vault.secrets where name in ('push_url', 'push_secret')")
        c.execute("select vault.create_secret('http://127.0.0.1:9/push', 'push_url'), vault.create_secret('s3', 'push_secret')")
        c.execute("update public.notifications set pushed_at = now()")
        count = lambda: c.execute("select count(*) from net.http_request_queue where url = 'http://127.0.0.1:9/push' and headers ->> 'X-Push-Secret' = 's3'").fetchone()[0]  # noqa: E731
        c.execute("select public.kick_push()")
        assert count() == 0  # nobody is waiting, so no call
        c.execute("insert into public.notifications(volunteer_id, kind, title) values (%s, 'cancelled', 'x')", (quin_me["self"]["id"],))
        c.execute("select public.kick_push()")
        assert count() == 1
        c.rollback()


def test_large_file_in_parts(world):
    org, day = world["org"], str((world["now"] + timedelta(days=40)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Big {TAG}", "starts_on": day, "ends_on": day}).json()
    # few people, long notes: 9 MB that has to be joined in the right order
    rows = "".join(f"Parts{i} Person,parts{i}-{TAG}@example.com,{'bring gloves ' * 7000}\n" for i in range(100))
    data = ("Nume Prenume,Email,Note\n" + rows).encode()
    part, up = 4 * 1024 * 1024, str(uuid.uuid4())
    raw = {**org, "Content-Type": "application/octet-stream"}
    assert len(data) > 2 * part
    for i in reversed(range(0, len(data), part)):
        assert api.put(f"/organizer/uploads/{up}/{i // part}", headers=raw, content=data[i:i + part]).status_code == 200
    assert api.put(f"/organizer/uploads/{up}/9", headers=raw, content=b"x" * (part + 1)).status_code == 413
    assert api.put(f"/organizer/uploads/{up}/5", headers={**raw, **world["vol"]}, content=b"x").status_code == 403
    form = {"uploads": json.dumps([{"id": up, "name": "big.csv"}]), "event_id": ev["id"], "consent": "true"}
    r = api.post("/organizer/import/preview", headers=org, data=form)
    assert r.status_code == 200 and r.json()["volunteers"] == 100, r.text
    r = api.post("/organizer/import", headers=org, data=form)
    assert r.status_code == 200, r.text
    with psycopg.connect(DB) as c:
        assert c.execute("select count(*) from public.upload_parts").fetchone() == (0,)
    assert api.post("/organizer/import", headers=org, data=form).status_code == 410


def test_unconfirmed_email_gets_no_imported_record(world, user):
    """Anyone can type anyone's address at sign-up, so an organizer has to agree first."""
    org, day = world["org"], str((world["now"] + timedelta(days=50)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Claim {TAG}", "starts_on": day, "ends_on": day}).json()
    api.post(f"/organizer/events/{ev['id']}/publish", headers=org)
    sheet = lambda phone: [("files", ("v.csv", f"Nume Prenume,Email,Telefon\nLungu Rita,rita-{TAG}@example.com,{phone}\n".encode(), "text/csv"))]  # noqa: E731
    form = {"event_id": ev["id"], "consent": "true"}
    assert api.post("/organizer/import", headers=org, files=sheet("069111222"), data=form).status_code == 200
    rita, me = user("Rita", proven=False)
    assert me["self"]["phone_e164"] is None and me["self"]["last_name"] == "Test"
    # importing again must not fill in the stranger's record either
    assert api.post("/organizer/import", headers=org, files=sheet("069111222"), data=form).status_code == 200
    assert api.get("/me", headers=rita).json()["self"]["phone_e164"] is None
    s = _shift(world, ev["id"], day, "Claimed", "09:00", "10:00")
    _join(world, rita, s)

    assert api.get("/organizer/matches", headers=world["coord"]).status_code == 403
    m = [x for x in api.get("/organizer/matches", headers=org).json()["matches"] if x["email"] == f"rita-{TAG}@example.com"]
    assert len(m) == 1 and m[0]["account"] == me["self"]["id"]
    pair = {"imported": m[0]["imported"], "account": m[0]["account"]}
    assert api.post("/organizer/matches", headers=rita, json=pair).status_code == 403
    assert api.post("/organizer/matches", headers=org, json=pair | {"imported": world["vol2_id"]}).status_code == 400
    assert api.post("/organizer/matches", headers=org, json=pair).status_code == 200
    after = api.get("/me", headers=rita).json()["self"]
    assert after["phone_e164"] == "+37369111222" and after["id"] == m[0]["imported"] and s in _mine(rita)
    assert not any(x["email"] == f"rita-{TAG}@example.com" for x in api.get("/organizer/matches", headers=org).json()["matches"])


def test_erasing_takes_the_new_data_along(world, user):
    (sam, sam_me), (uma, _) = user("Sam"), user("Uma")
    _befriend(sam, uma, f"uma-{TAG}@example.com")
    api.post("/me/push", headers=sam, json={"endpoint": f"https://fcm.googleapis.com/s-{TAG}", "p256dh": "k", "auth": "a"})
    out = api.get("/me/export", headers=sam).json()
    assert out["friends"] == [{"name": "Uma T.", "status": "accepted"}] and out["push_devices"] == 1 and out["settings"]["lang"] == "en"
    assert api.delete("/me", headers=sam).status_code == 200
    assert api.get("/me/friends", headers=uma).json()["friends"] == []
    with psycopg.connect(DB) as c:
        assert c.execute("select count(*) from public.push_subscriptions where volunteer_id = %s", (sam_me["self"]["id"],)).fetchone() == (0,)


def test_new_tables_and_internals_are_closed(world):
    claims = _claims("Vera", "volunteer")
    for rel in ("friendships", "push_subscriptions", "shift_splits", "join_requests", "account_invites", "friend_tries"):
        with psycopg.connect(DB) as c:
            try:  # no grant, or row security with no policy: nothing comes back either way
                assert _as(c, claims, f"select * from public.{rel}") == [], rel
            except psycopg.errors.InsufficientPrivilege:
                pass
    with psycopg.connect(DB) as c:
        assert _as(c, claims, "select * from public.upload_parts") == []
    for call in ("take_push_batch()", "kick_push()", "staff_ids(array['admin'])", "email_was_proven(gen_random_uuid())",
                 "are_friends(gen_random_uuid(), gen_random_uuid())", "queue_shift_reminders()",
                 "take_invite_batch()", "invite_holder('x')"):
        with psycopg.connect(DB) as c, pytest.raises(psycopg.errors.InsufficientPrivilege):
            _as(c, claims, f"select public.{call}")
    with psycopg.connect(DB) as c:
        assert _as(c, claims, "select * from public.known_emails()") == []


def test_organizer_approves_who_joins(world, user):
    org = world["org"]
    ev, day = _event(world, "Gate")
    a, b = _shift(world, ev, day, "Gate A", "09:00", "10:00"), _shift(world, ev, day, "Gate B", "11:00", "12:00")
    (val, val_me), (wes, wes_me) = user("Val"), user("Wes")
    waiting = lambda: [j for j in api.get("/organizer/joins", headers=org).json()["waiting"] if j["shift_id"] in (a, b)]  # noqa: E731
    ask = lambda h, s: api.post(f"/me/shifts/{s}", headers=h)  # noqa: E731
    assert ask(val, a).json() == {"status": "requested"} and ask(val, a).json() == {"status": "requested"}
    assert a not in _mine(val) and len(waiting()) == 1 and waiting()[0]["name"] == "Val Test"
    assert api.get("/me/requests", headers=val).json()["joins"] == [{"shift_id": a, "status": "pending"}]
    assert _titles(org).count("Val T. wants to join") == 1
    req = waiting()[0]["id"]
    for h in (val, world["coord"]):
        assert api.get("/organizer/joins", headers=h).status_code == 403
        assert api.post(f"/organizer/joins/{req}", headers=h, json={"approve": True}).status_code == 403
    with psycopg.connect(DB) as c, pytest.raises(psycopg.errors.RaiseException):  # nor by calling the function directly
        _as(c, _claims("Val", "volunteer"), "select public.review_join(%s, true)", (req,))

    # take it back, ask again, get in; the next shift of that event needs no approval
    assert api.delete(f"/me/requests/{a}", headers=val).status_code == 200 and waiting() == []
    ask(val, a)
    assert api.post(f"/organizer/joins/{waiting()[0]['id']}", headers=org, json={"approve": True}).status_code == 200
    assert a in _mine(val) and f"You’re in: Gate {TAG}" in _titles(val) and f"Вас приняли: Gate {TAG}" in _titles(val, "ru")
    assert ask(val, b).json() == {"status": "joined"}

    # declined for one shift, then invited to the other
    ask(wes, a)
    api.post(f"/organizer/joins/{waiting()[0]['id']}", headers=org, json={"approve": False})
    r = ask(wes, a)
    assert r.status_code == 400 and "declined" in r.json()["detail"] and a not in _mine(wes)
    api.post(f"/staff/shifts/{b}/invites", headers=org, json={"volunteer_ids": [wes_me["self"]["id"]]})
    assert ask(wes, b).json() == {"status": "joined"}


def test_swap_is_no_way_onto_another_event(world, user):
    (one, day), (two, _) = _event(world, "GateOne"), _event(world, "GateTwo")
    s1, s2 = _shift(world, one, day, "One", "09:00", "10:00"), _shift(world, two, day, "Two", "12:00", "13:00")
    (xen, _), (yan, _) = user("Xen"), user("Yan")
    _join(world, xen, s1)
    _join(world, yan, s2)
    r = api.post("/me/swaps", headers=xen, json={"from_shift": s1, "to_shift": s2})
    assert r.status_code == 400 and "let you join" in r.json()["detail"]
    _join(world, xen, _shift(world, two, day, "Two later", "15:00", "16:00"))
    swap = api.post("/me/swaps", headers=xen, json={"from_shift": s1, "to_shift": s2}).json()["id"]
    r = api.post(f"/me/swaps/{swap}", headers=yan, json={"accept": True})
    assert r.status_code == 400 and "let you join" in r.json()["detail"]


def test_imported_people_get_a_signup_link(world, user, monkeypatch):
    from app.notify import mail
    org, day = world["org"], str((world["now"] + timedelta(days=55)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Mail {TAG}", "starts_on": day, "ends_on": day}).json()
    user("Zed", proven=False)  # has an account already, so no letter
    sheet = [("files", ("v.csv", (f"Nume Prenume,Email,Telefon\nBotnaru Zoe,Zoe-{TAG}@example.com,069333444\n"
                                  f"Test Zed,zed-{TAG}@example.com,069333445\nFara Email,,069333446\n").encode(), "text/csv"))]
    form = {"event_id": ev["id"], "consent": "true"}
    with psycopg.connect(DB) as c:
        c.execute("delete from public.account_invites")
    r = api.post("/organizer/import", headers=org, files=sheet, data=form).json()
    assert r["invited"] == 1 and r["mail_ready"] is False
    assert api.post("/organizer/import", headers=org, files=sheet, data=form).json()["invited"] == 0  # one letter each

    sent = []

    class Server:
        broken = True
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def send_message(self, m):
            if Server.broken:
                raise mail.smtplib.SMTPServerDisconnected()
            sent.append(m)
    go = lambda: api.post("/internal/push", headers={"X-Push-Secret": "test-push-secret"}).json()["mail"]  # noqa: E731
    assert go() == {"sent": 0, "failed": 0}  # no mail account: nothing used up
    for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM"):
        monkeypatch.setenv(k, "relay@example.com")
    monkeypatch.setattr(mail, "_server", Server)
    rest = lambda: _db("update public.account_invites set taken_at = now() - interval '11 minutes' returning tries")  # noqa: E731

    def refused():
        raise OSError("no route")
    monkeypatch.setattr(mail, "_server", refused)
    for _ in range(4):  # an outage uses up none of the three tries
        assert go() == {"sent": 0, "failed": 1} and rest() == [(0,)]
    monkeypatch.setattr(mail, "_server", Server)
    assert go() == {"sent": 0, "failed": 1}
    Server.broken = False
    assert go() == {"sent": 0, "failed": 0}  # left alone for a while, so two runs can't send the same letter
    assert rest() == [(1,)]
    assert go() == {"sent": 1, "failed": 0} and go() == {"sent": 0, "failed": 0}
    assert sent[0]["To"].lower() == f"zoe-{TAG}@example.com"
    token = sent[0].get_content().split("/signup?invite=")[1].split()[0]
    assert api.get(f"/public/invites/{token}").json()["email"].lower() == f"zoe-{TAG}@example.com"
    assert api.get("/public/invites/wrong").status_code == 404

    # someone else's address with Zoe's link gets nothing; Zoe gets the record
    _, thief = user("Thief", proven=False, invite=token)
    assert thief["self"]["phone_e164"] is None
    _, zoe = user("Zoe", proven=False, invite=token)
    assert zoe["self"]["phone_e164"] == "+37369333444"
    assert api.get(f"/public/invites/{token}").status_code == 404  # used


def test_events_with_friends_are_counted(world, user):
    (abe, abe_me), (bea, bea_me) = user("Abe"), user("Bea")
    _befriend(abe, bea, f"bea-{TAG}@example.com")
    together = lambda h: api.get("/me/friends", headers=h).json()["events_together"]  # noqa: E731
    ev, day = _event(world, "Together")
    a, b = _shift(world, ev, day, "T1", "09:00", "10:00"), _shift(world, ev, day, "T2", "11:00", "12:00")
    _join(world, abe, a)
    _join(world, abe, b)
    _join(world, bea, b)
    with psycopg.connect(DB) as c:
        c.execute("update public.assignments set checked_in_at = now() where volunteer_id = %s", (abe_me["self"]["id"],))
    assert together(abe) == 0  # the friend didn't come
    with psycopg.connect(DB) as c:
        c.execute("update public.assignments set checked_in_at = now() where volunteer_id = %s", (bea_me["self"]["id"],))
    assert together(abe) == together(bea) == 1  # one event, though two shifts


def test_own_notice_cannot_be_turned_into_an_invite(world, user):
    """An invite lets someone onto a shift, so a volunteer must not be able to write one."""
    _, fox_me = user("Fox")
    ev, day = _event(world, "Forge")
    s, fid = _shift(world, ev, day, "Vault", "09:00", "10:00"), fox_me["self"]["id"]
    _db("insert into public.notifications(volunteer_id, kind, title) values (%s, 'cancelled', 'x')", (fid,))
    claims = _claims("Fox", "volunteer")
    for change in (f"kind = 'invite', shift_id = '{s}'", "muted = false", "title = 'y'"):
        with psycopg.connect(DB) as c, pytest.raises((psycopg.errors.InsufficientPrivilege, psycopg.errors.FeatureNotSupported)):
            _as(c, claims, f"update public.notifications set {change} where volunteer_id = %s returning id", (fid,))
    with psycopg.connect(DB) as c:
        assert len(_as(c, claims, "update public.notifications set read_at = now() where volunteer_id = %s returning id", (fid,))) == 1


def test_friend_limit_does_not_tell_who_has_an_account(world, user):
    answers = []
    user("Known")
    for name, who in (("Ask1", f"known-{TAG}@example.com"), ("Ask2", "nobody@example.com")):
        h, me = user(name)
        _db("insert into public.friend_tries(volunteer_id) select %s from generate_series(1, 49)", (me["self"]["id"],))
        answers.append([(r.status_code, r.json()) for r in (api.post("/me/friends", headers=h, json={"who": who}) for _ in range(2))])
    assert answers[0] == answers[1] and [s for s, _ in answers[0]] == [200, 400]


def test_corrected_address_kills_the_old_link(world, user):
    org, day = world["org"], str((world["now"] + timedelta(days=56)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Typo {TAG}", "starts_on": day, "ends_on": day}).json()
    form = {"event_id": ev["id"], "consent": "true"}

    def imp(mail):
        sheet = [("files", ("v.csv", f"Nume Prenume,Email,Telefon\nCorect Ana,{mail}-{TAG}@example.com,069444555\n".encode(), "text/csv"))]
        return api.post("/organizer/import", headers=org, files=sheet, data=form).json()["invited"]
    link = lambda token: _db("""update public.account_invites set token_hash = encode(extensions.digest(%s, 'sha256'), 'hex'), sent_at = now()
        where volunteer_id = (select id from public.volunteers where dedupe_key = app_blind('phone:+37369444555'))""", (token,))  # noqa: E731
    assert imp("typo") == 1
    link("old-link")
    assert imp("typo") == 0 and api.get("/public/invites/old-link").status_code == 200  # same address, link stays
    assert imp("corecta") == 1  # a new letter to the right address
    assert api.get("/public/invites/old-link").status_code == 404
    _, stranger = user("Corecta", proven=False, invite="old-link")
    assert stranger["self"]["phone_e164"] is None


def test_letters_given_up_on_are_retried_by_a_new_import(world):
    org, day = world["org"], str((world["now"] + timedelta(days=57)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Retry {TAG}", "starts_on": day, "ends_on": day}).json()
    sheet = [("files", ("v.csv", f"Nume Prenume,Email\nDin Nou,retry-{TAG}@example.com\n".encode(), "text/csv"))]
    imp = lambda: api.post("/organizer/import", headers=org, files=sheet, data={"event_id": ev["id"], "consent": "true"}).json()["invited"]  # noqa: E731
    assert imp() == 1 and imp() == 0
    _db("update public.account_invites set tries = 3 where sent_at is null")
    assert imp() == 1


def test_old_signup_letter_is_no_proof():
    """With confirmation off, signing up twice confirms an address whose letter nobody opened."""
    sql = open("../supabase/migrations/20261219000013_friends_splits_push.sql", encoding="utf-8").read()
    close = next(x for x in sql.splitlines() if x.startswith("update auth.users set confirmation_sent_at = null"))
    with psycopg.connect(DB) as c:  # rolled back at the end
        uid = c.execute("""insert into auth.users(id, email, aud, role, confirmation_sent_at)
            values (gen_random_uuid(), %s, 'authenticated', 'authenticated', now()) returning id""", (f"stale-{TAG}@example.com",)).fetchone()[0]
        c.execute(close)
        c.execute("update auth.users set email_confirmed_at = now() where id = %s", (uid,))
        assert c.execute("select public.email_was_proven(%s)", (uid,)).fetchone() == (False,)
        c.rollback()


def test_linking_keeps_attendance_and_the_phone(world, user):
    org = world["org"]
    ev, day = _event(world, "Attend")
    s = _shift(world, ev, day, "Came", "09:00", "10:00")
    h, me = user("Link", proven=False, age="33")
    acc = me["self"]["id"]
    assert api.put("/me/profile", headers=h, json={"first_name": "Link", "phone": "069777888", "age": 34}).status_code == 200
    with psycopg.connect(DB) as c:
        imp = c.execute("""insert into public.volunteers(dedupe_key, first_name, email_enc, purpose)
            values (%s, 'Link', app_pii_encrypt(%s), 't') returning id""", (f"email:link-{TAG}", f"link-{TAG}@example.com")).fetchone()[0]
        c.execute("insert into public.assignments(shift_id, volunteer_id, status, checked_in_at) values (%s, %s, 'present', now())", (s, imp))
        c.execute("insert into public.assignments(shift_id, volunteer_id) values (%s, %s)", (s, acc))
    assert api.post("/organizer/matches", headers=org, json={"imported": str(imp), "account": acc}).status_code == 200
    mine = api.get("/me/assignments", headers=h).json()["assignments"]
    assert [a["status"] for a in mine] == ["present"] and mine[0]["checked_in_at"]
    after = api.get("/me", headers=h).json()["self"]
    assert after["phone_e164"] == "+37369777888" and after["age"] == 34


def _split(shift, a, b, hours):
    """a hands over to b this many hours into the shift."""
    _db("""with s as (select id, starts_at + %s * interval '1 hour' as at from public.shifts where id = %s),
             x as (insert into public.assignments(shift_id, volunteer_id, covers_to) select id, %s, at from s),
             y as (insert into public.assignments(shift_id, volunteer_id, split_with, covers_from) select id, %s, %s, at from s)
        insert into public.notifications(volunteer_id, kind, title, shift_id, send_at)
        select p, 'handover', 'Handover in 15 minutes', s.id, s.at - interval '15 minutes' from s,
               unnest(array[%s, %s, (select coordinator_id from public.shifts where id = %s)]::uuid[]) p where p is not null""",
        (hours, shift, a, b, a, a, b, shift))


def test_two_splits_on_one_shift(world, user):
    ids = [user(n)[1]["self"]["id"] for n in ("Spa", "Spb", "Spc", "Spd")]
    ev, day = _event(world, "Pairs")
    s = _shift(world, ev, day, "Long", "09:00", "17:00", cap=2, coordinator_id=world["coord_id"])
    _split(s, ids[0], ids[1], 2)
    _split(s, ids[2], ids[3], 6)
    _db("update public.shifts set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = %s", (s,))
    reminders = lambda: _db("""select n.volunteer_id::text, round(extract(epoch from n.send_at + interval '15 minutes' - s.starts_at) / 3600)::int
        from public.notifications n join public.shifts s on s.id = n.shift_id where s.id = %s and n.kind = 'handover' order by 2""", (s,))  # noqa: E731
    assert sorted(reminders()) == sorted([(i, 2) for i in (*ids[:2], world["coord_id"])] + [(i, 6) for i in (*ids[2:], world["coord_id"])])
    # one pair ends: the coordinator hears only about the other
    _db("delete from public.assignments where shift_id = %s and volunteer_id = %s", (s, ids[0]))
    assert sorted(reminders()) == sorted((i, 6) for i in (*ids[2:], world["coord_id"]))
    assert _db("select public.spots_taken(%s)", (s,)) == [(2,)]


def test_erasing_the_first_half_gives_the_second_the_whole_shift(world, user):
    (_, a), (b, b_me), (_, c_me), (d, d_me) = user("Era"), user("Erb"), user("Erc"), user("Erd")
    ev, day = _event(world, "Erase")
    s = _shift(world, ev, day, "Half", "09:00", "17:00", cap=2)
    _split(s, a["self"]["id"], b_me["self"]["id"], 4)
    _split(s, c_me["self"]["id"], d_me["self"]["id"], 5)
    # both first halves at once, as the retention sweep does
    _db("delete from public.volunteers where id = any(%s::uuid[])", ([a["self"]["id"], c_me["self"]["id"]],))
    assert _db("select split_with, covers_from, covers_to from public.assignments where shift_id = %s", (s,)) == [(None, None, None)] * 2
    for h in (b, d):
        assert "Your split partner left, you have the whole shift again" in _titles(h)


def test_sweep_frees_future_places(world, user):
    _, me = user("Old")
    ev, day = _event(world, "Sweep")
    s = _shift(world, ev, day, "Later", "09:00", "10:00", cap=1)
    _db("insert into public.assignments(shift_id, volunteer_id) values (%s, %s)", (s, me["self"]["id"]))
    _db("update public.volunteers set retention_until = now() - interval '31 days' where id = %s", (me["self"]["id"],))
    _db("select public.gdpr_retention_sweep()")
    assert _db("select public.spots_taken(%s)", (s,)) == [(0,)]


def test_split_fails_if_the_first_person_leaves_meanwhile(world, user):
    import threading
    (one, one_me), (two, two_me) = user("Race1"), user("Race2")
    ev, day = _event(world, "Race")
    s = _shift(world, ev, day, "Race", "09:00", "13:00", cap=1, allow_split=True)
    _join(world, one, s)
    _join(world, two, _shift(world, ev, day, "Race later", "18:00", "19:00"))
    split = api.post("/me/splits", headers=one, json={"shift_id": s, "partner": two_me["self"]["id"], "handover_at": _handover(ev, s, one)[1]}).json()["id"]
    out = []
    with psycopg.connect(DB) as c:  # leaving, not committed yet
        c.execute("delete from public.assignments where shift_id = %s and volunteer_id = %s", (s, one_me["self"]["id"]))
        t = threading.Thread(target=lambda: out.append(api.post(f"/me/splits/{split}", headers=two, json={"accept": True})))
        t.start()
        t.join(1)
        c.commit()
    t.join(20)
    assert out[0].status_code == 400, out[0].text
    assert _db("select count(*) from public.assignments where shift_id = %s", (s,)) == [(0,)]


def test_push_is_not_held_up_or_skipped(world, user):
    (_, no_phone), (h, me) = user("Nophone"), user("Phone")
    vid = me["self"]["id"]
    dev = {"endpoint": f"https://fcm.googleapis.com/hold-{TAG}", "p256dh": "k", "auth": "a"}
    assert api.post("/me/push", headers=h, json=dev).status_code == 200
    _db("update public.push_subscriptions set created_at = now() - interval '1 day' where volunteer_id = %s", (vid,))
    _db("update public.notifications set pushed_at = now() where pushed_at is null")
    _db("""insert into public.notifications(volunteer_id, kind, title, send_at)
        select %s, 'cancelled', 'old', now() - interval '2 minutes' from generate_series(1, 200)""", (no_phone["self"]["id"],))
    _db("insert into public.notifications(volunteer_id, kind, title, send_at) values (%s, 'cancelled', 'now', now() - interval '1 minute')", (vid,))
    assert api.post("/me/push", headers=h, json=dev).status_code == 200  # the app was opened in between
    with psycopg.connect(DB) as c:
        assert [r[1] for r in c.execute("select * from public.take_push_batch()").fetchall()] == ["now"]
        c.rollback()
    # another person on this device gets nothing from before
    other, _ = user("Borrower")
    assert api.post("/me/push", headers=other, json=dev).status_code == 200
    assert _db("select created_at > now() - interval '1 minute' from public.push_subscriptions where endpoint = %s", (dev["endpoint"],)) == [(True,)]


def test_choice_covers_reminders_already_queued(user):
    h, me = user("Quiet")
    vid = me["self"]["id"]
    _db("insert into public.notifications(volunteer_id, kind, title, send_at) values (%s, 'reminder', 'r', now() + interval '1 day')", (vid,))
    muted = lambda: _db("select muted from public.notifications where volunteer_id = %s and kind = 'reminder'", (vid,))  # noqa: E731
    for off, want in ((["reminders"], True), ([], False)):
        assert api.put("/me/settings", headers=h, json={"notify_off": off}).status_code == 200
        assert muted() == [(want,)]


def test_parts_can_be_sent_again_and_dropped(world, user):
    org, up = world["org"], str(uuid.uuid4())
    org2, _ = user("Orla", "organizer")
    raw = lambda h: {**h, "Content-Type": "application/octet-stream"}  # noqa: E731
    put = lambda h, part, data: api.put(f"/organizer/uploads/{up}/{part}", headers=raw(h), content=data)  # noqa: E731
    stored = lambda: _db("select part, length(data) from public.upload_parts where upload = %s order by part", (up,))  # noqa: E731
    full = b"x" * (4 * 1024 * 1024)
    for i in range(10):
        assert put(org, i, full).status_code == 200
    up2 = str(uuid.uuid4())
    for i in range(5):  # 60 MB in all, the quota
        assert api.put(f"/organizer/uploads/{up2}/{i}", headers=raw(org), content=full).status_code == 200
    assert api.put(f"/organizer/uploads/{up2}/5", headers=raw(org), content=b"x").status_code == 400
    assert put(org, 0, full).status_code == 200 and put(org, 0, b"abc").status_code == 200
    assert stored()[0] == (0, 3) and len(stored()) == 10
    assert put(org2, 0, b"mine").status_code == 403 and stored()[0] == (0, 3)
    assert api.delete(f"/organizer/uploads/{up}", headers=org2).status_code == 200 and len(stored()) == 10
    assert api.delete(f"/organizer/uploads/{up}", headers=world["vol"]).status_code == 403
    for u in (up, up2):
        assert api.delete(f"/organizer/uploads/{u}", headers=org).status_code == 200
    assert _db("select count(*) from public.upload_parts") == [(0,)]


def test_file_over_the_limit(world):
    r = api.post("/organizer/import/preview", headers=world["org"],
                 files=[("files", ("v.csv", b"a" * (20 * 1024 * 1024 + 1), "text/csv"))])
    assert r.status_code == 413 and r.json()["detail"] == "each file must be 20 MB or smaller"


def test_personal_data_is_stored_encrypted(world, user):
    """Nothing readable in the tables or the audit log, and the tables keep their rules."""
    org, day = world["org"], str((world["now"] + timedelta(days=58)).date())
    ev = api.post("/organizer/events", headers=org, json={"name": f"Seal {TAG}", "starts_on": day, "ends_on": day}).json()
    sheet = [("files", ("v.csv", f"Nume Prenume,Email,Telefon,Disponibilitate\nZyxwvut Qqara,zyxwvut-{TAG}@example.com,069444777,sambata 10:00-12:00\n".encode(), "text/csv"))]
    for _ in range(2):  # the second time finds the same person again
        assert api.post("/organizer/import", headers=org, files=sheet, data={"event_id": ev["id"], "consent": "true"}).status_code == 200
    seen = [v for v in api.get("/organizer/volunteers", headers=org).json()["volunteers"] if "Zyxwvut" in f"{v['first_name']} {v['last_name']}"]
    assert len(seen) == 1 and seen[0]["phone_e164"] == "+37369444777" and seen[0]["availability_raw"]
    h, me = user("Sealyn")
    vid = me["self"]["id"]
    _db("insert into public.messages(sender_id, recipient_id, body) values (%s, %s, 'zyxwvut secret')", (vid, world["coord_id"]))
    _db("insert into public.notifications(volunteer_id, kind, title, body) values (%s, 'cancelled', 'zyxwvut title', 'zyxwvut body')", (vid,))
    _db("""insert into public.access_requests(user_id, role, full_name, email, organization)
           select auth_user_id, 'coordinator', 'zyxwvut', 'zyxwvut@example.com', 'zyxwvut' from public.volunteers where id = %s""", (vid,))
    with psycopg.connect(DB) as c:
        for t in ("sealed.volunteers", "sealed.messages", "sealed.notifications", "sealed.access_requests", "public.audit_log"):
            for word in ("zyxwvut", "69444777", "Sealyn"):
                assert c.execute(f"select count(*) from {t} t where t::text ilike %s", (f"%{word}%",)).fetchone()[0] == 0, (t, word)
        assert c.execute("select email from public.access_requests where full_name = 'zyxwvut'").fetchone() == ("zyxwvut@example.com",)
    claims = _claims("Sealyn", "volunteer")
    with psycopg.connect(DB) as c:
        for t in ("public.volunteers", "sealed.volunteers"):
            assert [r[0] for r in _as(c, claims, f"select id::text from {t}", ())] == [vid]
        assert _as(c, claims, "update public.volunteers set first_name = 'x' where id = %s returning id", (vid,)) == []
    for role_sql in ("select app_blind('a')", "select app_pii_key()"):
        with psycopg.connect(DB) as c, pytest.raises(psycopg.errors.InsufficientPrivilege):
            _as(c, claims, role_sql, ())


def _suggested(h):
    return {s["name"]: s for s in api.get("/me/friend-suggestions", headers=h).json()["suggestions"]}


def test_people_from_my_events_are_suggested(world, user):
    (sam, _), (sue, sue_me), (sid, _), (shy, _), (far, far_me) = (user(n) for n in ("Sam", "Sue", "Sid", "Shy", "Far"))
    ev, day = _event(world, "Suggest")
    a, b = _shift(world, ev, day, "Doors", "09:00", "10:00"), _shift(world, ev, day, "Bar", "11:00", "12:00")
    for h, s in ((sam, a), (sue, a), (sid, b), (shy, a)):
        _join(world, h, s)
    api.put("/me/settings", headers=shy, json={"share_events": False})

    got = _suggested(sam)
    assert list(got) == ["Sue T.", "Sid T."] and [s["same_shifts"] for s in got.values()] == [1, 0]
    assert set(got["Sue T."]) == {"id", "name", "same_shifts", "event", "mutual"}
    assert api.post("/me/friends", headers=sam, json={"who": far_me["self"]["id"]}).status_code == 400  # a stranger's id
    assert _suggested(far) == {}

    assert api.post("/me/friends", headers=sam, json={"who": got["Sue T."]["id"]}).status_code == 200
    assert [f["name"] for f in api.get("/me/friends", headers=sue).json()["friends"]] == ["Sam T."]
    assert list(_suggested(sam)) == ["Sid T."] and "Sam T." not in _suggested(sue)
    sam_id = api.get("/me", headers=sam).json()["self"]["id"]
    assert api.post(f"/me/friends/{sam_id}", headers=sue, json={"accept": True}).status_code == 200
    assert _suggested(sid)["Sam T."]["mutual"] == 0
    assert api.get("/me/friend-suggestions").status_code == 401


@pytest.mark.parametrize("route, body", [("mark_attendance", {"status": "present"}), ("mark", {"mark": "in"})])
def test_marked_by_hand_is_present_whatever_the_time(world, user, route, body):
    now = world["now"]
    ev, _ = _event(world, f"Clock {route}")
    for n, start, want in (("Tardy", now - timedelta(hours=1), "present"), ("Prompt", now - timedelta(minutes=5), "present")):
        _, me = user(n + route[-2:])
        s = api.post("/organizer/shifts", headers=world["org"], json=world["shift_body"] | {
            "event_id": ev, "starts_at": start.isoformat(), "ends_at": (now + timedelta(hours=2)).isoformat()}).json()["id"]
        vid = me["self"]["id"]
        _db("insert into public.assignments(shift_id, volunteer_id) values (%s, %s)", (s, vid))
        r = api.post(f"/coordinator/{route}", headers=world["org"], json={"volunteer_id": vid, "shift_id": s, **body})
        assert r.status_code == 200, r.text
        got = next(x for x in api.get("/staff/roster", headers=world["org"]).json()["roster"] if x["volunteer_id"] == vid and x["shift_id"] == s)
        assert got["status"] == want
