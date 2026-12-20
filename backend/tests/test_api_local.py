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
    def make(name, role=None, **meta):
        email = f"{name}-{TAG}@example.com".lower()
        svc = {"apikey": keys["SERVICE_ROLE_KEY"], "Authorization": f"Bearer {keys['SERVICE_ROLE_KEY']}"}
        body = {"email": email, "password": PASSWORD, "email_confirm": True,
                "user_metadata": {"full_name": f"{name} Test", "consent": "true", **meta}}
        if role:
            body["app_metadata"] = {"role": role}
        r = httpx.post(f"{AUTH}/admin/users", headers=svc, json=body)
        assert r.status_code == 200, r.text
        return login(name)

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

    assert api.post(f"/me/shifts/{sid}", headers=vol).status_code == 200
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
    api.post(f"/me/shifts/{sid}", headers=world["vol"])
    assert api.delete(f"/me/shifts/{sid}", headers=world["vol"]).status_code == 200
    assert sid not in _mine(world["vol"])
    assert any(n["kind"] == "left" for n in api.get("/me/notifications", headers=world["coord"]).json()["notifications"])
    assert api.delete(f"/me/shifts/{sid}", headers=world["vol"]).status_code == 400


def test_swap(world, user):
    ev, day = _event(world, "Swap")
    a, b = _shift(world, ev, day, "Early", "09:00", "11:00", cap=1), _shift(world, ev, day, "Late", "15:00", "17:00", cap=1)
    one, two = world["vol"], world["vol2"]
    third, _ = user("Tania")
    api.post(f"/me/shifts/{a}", headers=one)
    api.post(f"/me/shifts/{b}", headers=two)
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
    api.post(f"/me/shifts/{sid}", headers=world["vol"])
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


def test_export_and_delete_account(world, user):
    ev, day = _event(world, "Bye")
    sid = _shift(world, ev, day, "Tents", "09:00", "10:00")
    h, me = user("Dora")
    api.post(f"/me/shifts/{sid}", headers=h)
    data = api.get("/me/export", headers=h).json()
    assert data["volunteer"]["email"] == f"dora-{TAG}@example.com" and len(data["assignments"]) == 1
    assert api.delete("/me", headers=h).status_code == 200
    with psycopg.connect(DB) as c:
        assert c.execute("select 1 from auth.users where email = %s", (f"dora-{TAG}@example.com",)).fetchone() is None
        assert c.execute("select first_name, email_enc from volunteers where id = %s", (me["self"]["id"],)).fetchone() == ("Deleted volunteer", None)
        assert c.execute("select 1 from assignments where shift_id = %s", (sid,)).fetchone() is None
    assert api.get("/me", headers=h).status_code >= 400
