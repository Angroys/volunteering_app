"""Tests for migration 15, against a local Supabase stack like test_api_local.py.

    supabase start
    RELAY_LOCAL_STACK=1 .venv/bin/python -m pytest -q tests/test_after_sealing.py

Skipped otherwise. Connects to 127.0.0.1 only, never to the hosted project.
"""
import json
import os
import subprocess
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
DAY = str((datetime.now(ZoneInfo("Europe/Chisinau")) + timedelta(days=40)).date())


@pytest.fixture(scope="module")
def keys():
    out = subprocess.run(["supabase", "status", "-o", "json"], capture_output=True, text=True, cwd="..").stdout
    with psycopg.connect(DB, autocommit=True) as c:
        for name in ("pii_master", "qr_jwt_secret"):
            if not c.execute("select 1 from vault.secrets where name = %s", (name,)).fetchone():
                c.execute("select vault.create_secret(%s, %s)", (uuid.uuid4().hex * 2, name))
    return json.loads(out[out.index("{"):out.rindex("}") + 1])


@pytest.fixture(scope="module")
def user(keys):
    """Makes a signed-in person: (headers, volunteer id). No letter was sent, as on the live project."""
    base = []  # a hidden event of the first organizer, so they see the people made after it

    def make(name, role=None, **meta):
        svc = {"apikey": keys["SERVICE_ROLE_KEY"], "Authorization": f"Bearer {keys['SERVICE_ROLE_KEY']}"}
        body = {"email": _mail(name), "password": PASSWORD, "email_confirm": True,
                "user_metadata": {"full_name": f"{name} Test", "consent": "true", **meta}}
        if role:
            body["app_metadata"] = {"role": role}
        r = httpx.post(f"{AUTH}/admin/users", headers=svc, json=body)
        assert r.status_code == 200, r.text
        h, vid = login(name)[:2]
        if role == "organizer" and not base:
            base.append(_base_event(_mail(name)))
        elif role is None and base:
            _link(base[0], vid)
        return h, vid

    def login(name):
        r = httpx.post(f"{AUTH}/token?grant_type=password", headers={"apikey": keys["ANON_KEY"]},
                       json={"email": _mail(name), "password": PASSWORD})
        assert r.status_code == 200, r.text
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        me = api.get("/me", headers=h)
        assert me.status_code == 200, me.text
        return h, me.json()["self"]["id"], me.json()["role"]
    make.login = login
    make.base = base
    return make


@pytest.fixture(scope="module")
def world(user):
    org, _ = user("Orla", "organizer")
    coord, coord_id = user("Cleo", "coordinator")
    user("Otto", "coordinator")
    vol, vol_id = user("Vito")
    return dict(org=org, coord=coord, coord_id=coord_id, vol=vol, vol_id=vol_id)


def _base_event(email):
    return _db("""insert into public.events(slug, name, starts_at, ends_at, owner_user_id)
        select %s, %s, now() + interval '300 days', now() + interval '301 days', id from auth.users where email = %s
        returning id""", (f"base-{TAG}", f"Base {TAG}", email))[0][0]


def _link(event, vid):
    _db("insert into public.event_volunteers(event_id, volunteer_id) values (%s, %s) on conflict do nothing", (event, vid))


def _mail(name):
    return f"{name}-seal-{TAG}@example.com".lower()


def _event(world, name, publish=True):
    ev = api.post("/organizer/events", headers=world["org"], json={"name": f"{name} {TAG}", "starts_on": DAY, "ends_on": DAY})
    assert ev.status_code == 200, ev.text
    if publish:
        assert api.post(f"/organizer/events/{ev.json()['id']}/publish", headers=world["org"]).status_code == 200
    return ev.json()["id"]


def _shift(world, ev, task, a, b, cap=3, coordinator=None):
    r = api.post("/organizer/shifts", headers=world["org"], json={
        "event_id": ev, "task": task, "min_headcount": 1, "max_headcount": cap,
        "starts_at": f"{DAY}T{a}", "ends_at": f"{DAY}T{b}", "coordinator_id": coordinator})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def _available(world, vid, start, end):
    r = api.put(f"/organizer/volunteers/{vid}/availability", headers=world["org"],
                json=[{"weekday": -1, "start": start, "end": end}])
    assert r.status_code == 200, r.text


def _db(sql, args=()):
    with psycopg.connect(DB) as c:
        cur = c.execute(sql, args)
        return cur.fetchall() if cur.description else None


def _claims(name, role, aal="aal1"):
    uid = _db("select id from auth.users where email = %s", (_mail(name),))[0][0]
    return {"sub": str(uid), "role": "authenticated", "aal": aal, "app_metadata": {"role": role}}


def _as(claims, sql, args=()):
    """Straight to the database, as a PostgREST call would. Rolled back."""
    with psycopg.connect(DB) as c:
        c.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
        c.execute("set local role authenticated")
        rows = c.execute(sql, args).fetchall()
        c.rollback()
    return rows


def _decrypts(claims, sql, args=()):
    """(rows, how many values were decrypted). The counter is rolled back with the rest."""
    with psycopg.connect(DB) as c:
        c.execute("create temp sequence decrypts")
        body = c.execute("select pg_get_functiondef('app_pii_decrypt(bytea)'::regprocedure)").fetchone()[0]
        head, begin, rest = body.partition("begin")
        assert begin, "app_pii_decrypt is no longer plpgsql"
        c.execute(head + "begin perform nextval('pg_temp.decrypts');" + rest)
        c.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
        rows = c.execute(sql, args).fetchall()
        last, called = c.execute("select last_value, is_called from pg_temp.decrypts").fetchone()
        c.rollback()
    return rows, last if called else 0


# Decrypts ------------------------------------------------------------------
def test_auto_assign_picks_the_same_people(world, user):
    (_, early), (_, late) = user("Early"), user("Late")
    _available(world, early, "08:00", "13:00")
    _available(world, late, "14:00", "20:00")
    ev = _event(world, "Auto")
    # Room for everyone in the database, so people from other tests don't push these two out.
    morning = _shift(world, ev, "Morning", "09:00", "12:00", cap=5000)
    clash = _shift(world, ev, "Same time", "10:00", "12:00", cap=5000)
    evening = _shift(world, ev, "Evening", "15:00", "18:00", cap=5000)
    r = api.post("/organizer/assign", headers=world["org"], json={"event": f"Auto {TAG}", "dry_run": True})
    assert r.status_code == 200, r.text
    got = {(a["shift_id"], a["volunteer_id"]) for a in r.json()["assigned"]}
    assert (morning, early) in got and (clash, early) not in got and (evening, early) not in got
    assert (evening, late) in got and (morning, late) not in got
    with pytest.raises(psycopg.errors.RaiseException, match="organizer only"):
        _as(_claims("Vito", "volunteer"), "select * from public.assign_volunteers(%s)", (f"Auto {TAG}",))


def test_auto_assign_leaves_out_started_shifts_and_staff(world, user):
    _, ada = user("Adaline")
    _available(world, ada, "00:00", "23:59")
    _link(user.base[0], world["coord_id"])  # left out for being staff, not for being a stranger
    _available(world, world["coord_id"], "00:00", "23:59")
    ev = _event(world, "Started")
    ahead = _shift(world, ev, "Ahead", "09:00", "10:00", cap=5000)
    begun = _shift(world, ev, "Begun", "11:00", "12:00", cap=5000)
    _db("update public.shifts set starts_at = now() - interval '1 hour', ends_at = now() + interval '1 hour' where id = %s", (begun,))
    r = api.post("/organizer/assign", headers=world["org"], json={"event": f"Started {TAG}", "dry_run": True}).json()
    assert {a["shift_id"] for a in r["assigned"]} == {ahead}
    names = {a["volunteer_id"]: a["name"] for a in r["assigned"]}
    assert names[ada] == "Adaline T." and world["coord_id"] not in names and r["no_times"] >= 0
    assert _db("select count(*) from public.assignments where shift_id = %s", (ahead,)) == [(0,)]  # only a preview
    pairs = [[a["shift_id"], a["volunteer_id"]] for a in r["assigned"]]
    body = {"event": f"Started {TAG}", "expected": pairs[1:]}
    assert api.post("/organizer/assign", headers=world["org"], json=body).status_code == 409
    assert _db("select count(*) from public.assignments where shift_id = %s", (ahead,)) == [(0,)]
    assert api.post("/organizer/assign", headers=world["org"], json=body | {"expected": pairs}).json()["count"] == len(pairs)
    for vid in (ada, world["coord_id"]):  # so they don't take a place in other tests
        assert api.put(f"/organizer/volunteers/{vid}/availability", headers=world["org"], json=[]).status_code == 200


def test_auto_assign_decrypts_once_however_many_shifts(world):
    ev, org = _event(world, "Count"), _claims("Orla", "organizer")
    count = lambda: _decrypts(org, "select * from public.assign_volunteers(%s)", (f"Count {TAG}",))[1]  # noqa: E731
    _shift(world, ev, "S0", "08:00", "09:00", cap=1)
    one = count()
    for h in range(9, 13):
        _shift(world, ev, f"S{h}", f"{h:02}:00", f"{h + 1:02}:00", cap=1)
    assert one > 0 and count() == one


def test_schedule_decrypts_each_name_once(world):
    ev, org = _event(world, "Names"), _claims("Orla", "organizer")
    for h in (9, 10, 11):
        s = _shift(world, ev, f"N{h}", f"{h:02}:00", f"{h + 1:02}:00", coordinator=world["coord_id"])
        _db("insert into public.assignments(shift_id, volunteer_id) values (%s, %s)", (s, world["vol_id"]))
    rows, n = _decrypts(org, "select public.app_shifts(%s)", (ev,))
    shifts = rows[0][0]
    assert [s["task"] for s in shifts] == ["N9", "N10", "N11"]
    assert all(s["coordinator"] == "Cleo Test" and s["volunteers"] == ["Vito T."] and s["taken"] == 1 for s in shifts)
    assert n == 4  # first and last name of two people


def test_candidates_decrypt_each_value_once(world, user):
    (_, fits), (_, outside), (_, unknown) = user("Fits"), user("Outside"), user("Unknown")
    _available(world, fits, "08:00", "20:00")
    _available(world, outside, "18:00", "20:00")
    ev = _event(world, "Cands")
    for vid in (fits, outside, unknown):  # a coordinator picks from the people of that event
        _db("insert into public.event_volunteers(event_id, volunteer_id) values (%s, %s)", (ev, vid))
    s = _shift(world, ev, "Desk", "09:00", "11:00", coordinator=world["coord_id"])
    rows, n = _decrypts(_claims("Cleo", "coordinator"), "select id, first_name, fit from public.shift_candidates(%s)", (s,))
    fit = {str(r[0]): r[2] for r in rows}
    assert (fit[fits], fit[outside], fit[unknown]) == ("fits", "outside", "unknown")
    assert world["coord_id"] not in fit
    assert 0 < n <= 3 * len(rows)  # first name, last name, availability
    with pytest.raises(psycopg.errors.RaiseException, match="not allowed"):
        _as(_claims("Otto", "coordinator"), "select * from public.shift_candidates(%s)", (s,))


# Drafts --------------------------------------------------------------------
def test_drafts_are_closed_to_direct_reads(world):
    ev = _event(world, "Secret", publish=False)
    mine = _shift(world, ev, "Run", "09:00", "10:00", coordinator=world["coord_id"])
    _shift(world, ev, "Other", "11:00", "12:00")

    def sees(claims):
        return tuple(_as(claims, f"select count(*) from public.{t}", (ev,))[0][0] for t in (
            "events where id = %s", "shifts where event_id = %s",
            "shift_coverage where shift_id in (select id from public.shifts where event_id = %s)"))
    vito, otto = _claims("Vito", "volunteer"), _claims("Otto", "coordinator")
    assert sees(vito) == sees(otto) == (0, 0, 0)
    assert sees(_claims("Orla", "organizer")) == (1, 2, 2)
    assert sees(_claims("Cleo", "coordinator")) == (1, 2, 1)  # coverage lists the shifts they run
    assert sees(_claims("Vito", "admin", "aal2")) == (1, 2, 2)
    assert sees(_claims("Vito", "admin", "aal1")) == (0, 0, 0)  # no second factor

    # Someone already on the draft still has it in the app, and their own row.
    _db("insert into public.assignments(shift_id, volunteer_id) values (%s, %s)", (mine, world["vol_id"]))
    assert ev in [e["id"] for e in api.get("/schedule", headers=world["vol"]).json()["events"]]
    assert mine in [a["shift_id"] for a in api.get("/me/assignments", headers=world["vol"]).json()["assignments"]]
    assert sees(vito) == (0, 0, 0)

    assert api.post(f"/organizer/events/{ev}/publish", headers=world["org"]).status_code == 200
    assert sees(vito) == sees(otto) == (1, 2, 0)  # the schedule is public, coverage is for those who run the shifts


# Access requests -------------------------------------------------------------
def test_staff_can_be_approved_without_a_confirmation_letter(world, user):
    """Email confirmation is off, so requiring a proven email would lock out every new coordinator."""
    user("Newco", requested_role="coordinator", organization="Green")
    seen = api.get("/staff/access_requests", headers=world["org"]).json()["requests"]
    ask = next(r for r in seen if r["email"] == _mail("Newco"))
    assert _db("select public.email_was_proven(id) from auth.users where email = %s", (_mail("Newco"),)) == [(False,)]
    r = api.post(f"/staff/access_requests/{ask['id']}", headers=world["org"], json={"approve": True})
    assert r.status_code == 200, r.text
    assert user.login("Newco")[2] == "coordinator"


# Friend milestones -------------------------------------------------------------
def _friends_at_an_event(world, a, b, mail, name):
    assert api.post("/me/friends", headers=a[0], json={"who": mail}).status_code == 200
    assert api.post(f"/me/friends/{a[1]}", headers=b[0], json={"accept": True}).status_code == 200
    s = _shift(world, _event(world, name), "Together", "09:00", "10:00")
    for vid in (a[1], b[1]):
        _db("insert into public.assignments(shift_id, volunteer_id, checked_in_at) values (%s, %s, now())", (s, vid))


def _together(h):
    return api.get("/me/friends", headers=h).json()["events_together"]


def test_milestone_stays_after_removing_a_friend(world, user):
    ada, ben = user("Ada"), user("Ben")
    _friends_at_an_event(world, ada, ben, _mail("Ben"), "Duo")
    assert _together(ada[0]) == _together(ben[0]) == 1
    assert api.delete(f"/me/friends/{ben[1]}", headers=ada[0]).status_code == 200
    assert api.get("/me/friends", headers=ada[0]).json()["friends"] == []
    assert _together(ada[0]) == _together(ben[0]) == 1  # both keep it
    assert _together(world["vol"]) == 0


def test_milestone_stays_when_the_friend_deletes_their_account(world, user):
    eli, fran = user("Eli"), user("Fran")
    _friends_at_an_event(world, eli, fran, _mail("Fran"), "Pair")
    assert api.delete("/me", headers=fran[0]).status_code == 200
    assert _together(eli[0]) == 1


def test_internals_are_closed():
    for call in ("count_friend_events(gen_random_uuid())", "app_shifts(gen_random_uuid())"):
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            _as({"sub": str(uuid.uuid4())}, f"select public.{call}")
