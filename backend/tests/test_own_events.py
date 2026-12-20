"""An organizer manages their own events only (migration 22), against a local Supabase stack.

    supabase start
    RELAY_LOCAL_STACK=1 .venv/bin/python -m pytest -q tests/test_own_events.py

Skipped otherwise. Connects to 127.0.0.1 only, never to the hosted project.
"""
import itertools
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
NO_ACCESS = (400, 403, 404)
days = itertools.count(40)  # every event gets its own day, so shifts never clash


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
    """Makes a signed-in person: (headers, volunteer id). Volunteers are free all day."""
    def make(name, role=None):
        svc = {"apikey": keys["SERVICE_ROLE_KEY"], "Authorization": f"Bearer {keys['SERVICE_ROLE_KEY']}"}
        body = {"email": _mail(name), "password": PASSWORD, "email_confirm": True,
                "user_metadata": {"full_name": f"{name} Test", "consent": "true"}}
        if role:
            body["app_metadata"] = {"role": role}
        r = httpx.post(f"{AUTH}/admin/users", headers=svc, json=body)
        assert r.status_code == 200, r.text
        r = httpx.post(f"{AUTH}/token?grant_type=password", headers={"apikey": keys["ANON_KEY"]},
                       json={"email": _mail(name), "password": PASSWORD})
        assert r.status_code == 200, r.text
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        me = api.get("/me", headers=h)
        assert me.status_code == 200, me.text
        if not role:
            r = api.put("/me/profile", headers=h, json={"first_name": name, "last_name": "Test", "availability": [
                {"weekday": -1, "start": "00:00", "end": "23:59"}]})
            assert r.status_code == 200, r.text
        return h, me.json()["self"]["id"]
    return make


@pytest.fixture(scope="module")
def world(user):
    """Alma and Bruno each run a published event and a draft. Sam is on both published ones."""
    w = {}
    for key, name, role in (("a", "Alma", "organizer"), ("b", "Bruno", "organizer"), ("coord", "Cleo", "coordinator"),
                            ("ann", "Ann", None), ("bea", "Bea", None), ("sam", "Sam", None), ("nobody", "Nora", None)):
        w[key], w[f"{key}_id"] = user(name, role)
    w["a_ev"], w["a_day"] = _event(w["a"], "Alma event")
    w["b_ev"], w["b_day"] = _event(w["b"], "Bruno event")
    w["a_draft"], day = _event(w["a"], "Alma draft", publish=False)
    _shift(w["a"], w["a_draft"], day)
    w["b_draft"], day = _event(w["b"], "Bruno draft", publish=False)
    w["b_draft_shift"] = _shift(w["b"], w["b_draft"], day)
    w["a_shift"] = _shift(w["a"], w["a_ev"], w["a_day"], coordinator=w["coord_id"])
    w["b_shift"] = _shift(w["b"], w["b_ev"], w["b_day"])
    for s, people in (("a_shift", ("ann", "sam")), ("b_shift", ("bea", "sam"))):
        for p in people:
            _put_on(w[s], w[f"{p}_id"])
    return w


def _mail(name):
    return f"{name}-own-{TAG}@example.com".lower()


def _event(h, name, publish=True):
    day = str((datetime.now(ZoneInfo("Europe/Chisinau")) + timedelta(days=next(days))).date())
    r = api.post("/organizer/events", headers=h, json={"name": f"{name} {TAG}", "starts_on": day, "ends_on": day})
    assert r.status_code == 200, r.text
    ev = r.json()["id"]
    if publish:
        assert api.post(f"/organizer/events/{ev}/publish", headers=h).status_code == 200
    return ev, day


def _shift_body(ev, day, coordinator=None):
    return {"event_id": ev, "task": "Desk", "min_headcount": 1, "max_headcount": 50,
            "starts_at": f"{day}T09:00", "ends_at": f"{day}T11:00", "coordinator_id": coordinator}


def _shift(h, ev, day, coordinator=None):
    r = api.post("/organizer/shifts", headers=h, json=_shift_body(ev, day, coordinator))
    assert r.status_code == 200, r.text
    return r.json()["id"]


def _db(sql, args=()):
    with psycopg.connect(DB) as c:
        cur = c.execute(sql, args)
        return cur.fetchall() if cur.description else None


def _put_on(shift, vid):
    _db("insert into public.assignments(shift_id, volunteer_id) values (%s, %s)", (shift, vid))


def _ask(shift, vid, status="pending"):
    return str(_db("insert into public.join_requests(shift_id, volunteer_id, status) values (%s, %s, %s) returning id",
                   (shift, vid, status))[0][0])


def _link(ev, vid):
    _db("insert into public.event_volunteers(event_id, volunteer_id) values (%s, %s)", (ev, vid))


def _uid(name):
    return str(_db("select id from auth.users where email = %s", (_mail(name),))[0][0])


def _claims(name, role, aal="aal1"):
    return {"sub": _uid(name), "role": "authenticated", "aal": aal, "app_metadata": {"role": role}}


def _sign_in(c, claims):
    c.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
    c.execute("set local role authenticated")


def _as(claims, sql, args=()):
    """Straight to the database, as a PostgREST call would. Rolled back."""
    with psycopg.connect(DB) as c:
        _sign_in(c, claims)
        rows = c.execute(sql, args).fetchall()
        c.rollback()
    return rows


def _after_write(claims, sql, args, check, check_args):
    """Try a write as this person, then read the result as the superuser. Rolled back."""
    with psycopg.connect(DB) as c:
        c.execute("select 1")  # opens the transaction, so the block below is only a savepoint
        try:
            with c.transaction():
                _sign_in(c, claims)
                c.execute(sql, args)
        except (psycopg.errors.InsufficientPrivilege, psycopg.errors.RaiseException):
            pass
        c.execute("reset role")
        rows = c.execute(check, check_args).fetchall()
        c.rollback()
    return rows


def _people(h):
    r = api.get("/organizer/volunteers", headers=h)
    assert r.status_code == 200, r.text
    return {v["id"]: v for v in r.json()["volunteers"]}


def _events(h):
    return {e["id"]: e for e in api.get("/schedule", headers=h).json()["events"]}


def _organizers(h, ev):
    r = api.get(f"/organizer/events/{ev}/organizers", headers=h)
    assert r.status_code == 200, r.text
    return {o["email"]: o for o in r.json()["organizers"]}


def _add(h, ev, name):
    return api.post(f"/organizer/events/{ev}/organizers", headers=h, json={"email": _mail(name)})


def _csv(people):
    rows = "".join(f"Import {n},{_mail(n)}\n" for n in people)
    return [("files", ("people.csv", f"Nume Prenume,Email\n{rows}".encode(), "text/csv"))]


def _import(h, ev, *people):
    return api.post("/organizer/import", headers=h, files=_csv(people), data={"event_id": ev, "consent": "true"})


# The schedule ----------------------------------------------------------------
def test_schedule_marks_own_events_and_hides_foreign_drafts(world):
    for me, other in (("a", "b"), ("b", "a")):
        seen = _events(world[me])
        assert seen[world[f"{me}_ev"]]["mine"] is True and seen[world[f"{me}_draft"]]["mine"] is True
        assert seen[world[f"{other}_ev"]]["mine"] is False
        assert world[f"{other}_draft"] not in seen
        assert all(isinstance(e["mine"], bool) for e in seen.values())


def test_volunteers_see_every_published_event(world):
    seen = _events(world["nobody"])
    assert {world["a_ev"], world["b_ev"]} <= set(seen)
    assert not {world["a_draft"], world["b_draft"]} & set(seen)
    assert seen[world["a_ev"]]["mine"] is False


def test_coordinator_keeps_their_own_shifts(world):
    coord = world["coord"]
    assert {r["shift_id"] for r in api.get("/staff/roster", headers=coord).json()["roster"]} == {world["a_shift"]}
    assert api.get(f"/staff/shifts/{world['a_shift']}/candidates", headers=coord).status_code == 200
    assert api.get(f"/staff/shifts/{world['b_shift']}/candidates", headers=coord).status_code in NO_ACCESS
    mark = {"volunteer_id": world["ann_id"], "shift_id": world["a_shift"], "mark": "undo"}
    assert api.post("/coordinator/mark", headers=coord, json=mark).status_code == 200
    foreign = {"volunteer_id": world["bea_id"], "shift_id": world["b_shift"], "mark": "undo"}
    assert api.post("/coordinator/mark", headers=coord, json=foreign).status_code in NO_ACCESS
    assert api.get("/organizer/volunteers", headers=coord).status_code == 403
    # both organizers can still choose this coordinator for a shift
    for h in (world["a"], world["b"]):
        assert world["coord_id"] in [c["id"] for c in api.get("/organizer/coordinators", headers=h).json()["coordinators"]]


# Someone else's event ----------------------------------------------------------
# What each call needs is in t: a fresh published event of Bruno's, see _target.
CALLS = {
    "update event": lambda t: ("PUT", f"/organizer/events/{t['ev']}", {"json": {"name": t["name"] + " new", "starts_on": t["day"], "ends_on": t["day"]}}),
    "delete event": lambda t: ("DELETE", f"/organizer/events/{t['ev']}", {}),
    "publish": lambda t: ("POST", f"/organizer/events/{t['draft']}/publish", {}),
    "unpublish": lambda t: ("DELETE", f"/organizer/events/{t['ev']}/publish", {}),
    "create shift": lambda t: ("POST", "/organizer/shifts", {"json": _shift_body(t["ev"], t["day"])}),
    "update shift": lambda t: ("PUT", f"/organizer/shifts/{t['shift']}", {"json": _shift_body(t["ev"], t["day"]) | {"task": "Taken over"}}),
    "delete shift": lambda t: ("DELETE", f"/organizer/shifts/{t['shift']}", {}),
    "import": lambda t: ("POST", "/organizer/import", {"files": _csv([f"Imp{t['n']}"]), "data": {"event_id": t["ev"], "consent": "true"}}),
    "assign": lambda t: ("POST", f"/staff/shifts/{t['shift']}/assign", {"json": {"volunteer_id": t["sam"]}}),
    "auto-assign": lambda t: ("POST", "/organizer/assign", {"json": {"event": t["name"]}}),
    "announce by event": lambda t: ("POST", "/coordinator/announce", {"json": {"title": "Hello", "event": t["name"]}}),
    "announce by shift": lambda t: ("POST", "/coordinator/announce", {"json": {"title": "Hello", "shift_id": t["shift"]}}),
    "candidates": lambda t: ("GET", f"/staff/shifts/{t['shift']}/candidates", {}),
    "read invites": lambda t: ("GET", f"/staff/shifts/{t['shift']}/invites", {}),
    "invite": lambda t: ("POST", f"/staff/shifts/{t['shift']}/invites", {"json": {"volunteer_ids": [t["sam"]]}}),
    "mark attendance": lambda t: ("POST", "/coordinator/mark_attendance", {"json": {"volunteer_id": t["bea"], "shift_id": t["shift"], "status": "present"}}),
    "mark by hand": lambda t: ("POST", "/coordinator/mark", {"json": {"volunteer_id": t["bea"], "shift_id": t["shift"], "mark": "in"}}),
    "review join": lambda t: ("POST", f"/organizer/joins/{t['ask']}", {"json": {"approve": True}}),
    "export": lambda t: ("GET", "/organizer/export.csv", {"params": {"event": t["name"]}}),
    "list organizers": lambda t: ("GET", f"/organizer/events/{t['ev']}/organizers", {}),
    "add organizer": lambda t: ("POST", f"/organizer/events/{t['ev']}/organizers", {"json": {"email": _mail("Alma")}}),
    "remove organizer": lambda t: ("DELETE", f"/organizer/events/{t['ev']}/organizers/{t['helper']}", {}),
}


@pytest.fixture(scope="module")
def helper(user):
    user("Hugo", "organizer")
    return _uid("Hugo")


def _target(w, helper):
    """Bruno's event with someone on it, someone waiting, an invited person and a co-organizer."""
    n = uuid.uuid4().hex[:6]
    ev, day = _event(w["b"], f"Target {n}")
    draft, _ = _event(w["b"], f"Target draft {n}", publish=False)
    s = _shift(w["b"], ev, day)
    _put_on(s, w["bea_id"])
    ask = _ask(s, w["nobody_id"])
    _db("insert into public.notifications(volunteer_id, kind, title, shift_id) values (%s, 'invite', 'x', %s)", (w["bea_id"], s))
    _db("insert into public.event_organizers(event_id, user_id) values (%s, %s)", (ev, helper))
    return dict(n=n, ev=ev, draft=draft, day=day, name=f"Target {n} {TAG}", shift=s, ask=ask, helper=helper,
                bea=w["bea_id"], sam=w["sam_id"])


def _state(t):
    evs = [t["ev"], t["draft"]]
    shifts = "(select id from public.shifts where event_id = any(%s::uuid[]))"
    return [sorted(map(str, _db(sql, (evs,)))) for sql in (
        "select id, name, published_at, owner_user_id from public.events where id = any(%s::uuid[])",
        "select id, event, task, starts_at, coordinator_id from public.shifts where event_id = any(%s::uuid[])",
        f"select * from public.assignments where shift_id in {shifts}",
        f"select id, status from public.join_requests where shift_id in {shifts}",
        f"select id from public.notifications where shift_id in {shifts}",
        "select * from public.event_organizers where event_id = any(%s::uuid[])",
        "select * from public.event_volunteers where event_id = any(%s::uuid[])")]


def _call(h, call, t):
    method, path, extra = CALLS[call](t)
    return api.request(method, path, headers=h, **extra)


def _is_empty(r):
    if "json" not in r.headers["content-type"]:
        return not r.text.strip()
    return not any(v for k, v in r.json().items() if k != "no_times")


@pytest.mark.parametrize("call", CALLS)
def test_someone_elses_event_is_closed(world, helper, call):
    t = _target(world, helper)
    hello = lambda: _db("select count(*) from public.notifications where title = 'Hello' and volunteer_id = %s", (t["bea"],))  # noqa: E731
    before, told = _state(t), hello()
    r = _call(world["a"], call, t)
    assert r.status_code in NO_ACCESS or (r.status_code == 200 and _is_empty(r)), (r.status_code, r.text)
    assert _state(t) == before and hello() == told
    if call == "import":
        assert _mail(f"Imp{t['n']}") not in {v["email"] for v in _people(world["a"]).values()}
    # the same call works for the organizer of the event, so it was not refused for another reason
    if call == "add organizer":
        assert _add(world["b"], t["ev"], "Alma").status_code == 200
        _db("delete from public.event_organizers where event_id = %s and user_id = %s", (t["ev"], _uid("Alma")))
    else:
        r = _call(world["b"], call, t)
        assert r.status_code == 200 and not _is_empty(r), (r.status_code, r.text)


def test_lists_hold_own_events_only(world):
    asks = {k: _ask(world[f"{k}_shift"], world["nobody_id"]) for k in "ab"}
    try:
        for me, other, stranger in (("a", "b", "Bea"), ("b", "a", "Ann")):
            h = world[me]
            waiting = {j["id"] for j in api.get("/organizer/joins", headers=h).json()["waiting"]}
            assert asks[me] in waiting and asks[other] not in waiting
            roster = {r["shift_id"] for r in api.get("/staff/roster", headers=h).json()["roster"]}
            assert world[f"{me}_shift"] in roster and world[f"{other}_shift"] not in roster
            everything = api.get("/organizer/export.csv", headers=h).text
            assert world[f"{me}_shift"] in everything and world[f"{other}_shift"] not in everything
            assert _mail(stranger) not in everything
    finally:
        _db("delete from public.join_requests where id = any(%s::uuid[])", (list(asks.values()),))


def test_hours_come_from_own_events(world):
    """Sam is on both events, and each organizer sees the hours from theirs."""
    for s, hours in (("a_shift", 2), ("b_shift", 3)):
        _db("""update public.assignments set status = 'present', checked_in_at = now() - %s * interval '1 hour', checked_out_at = now()
                where shift_id = %s and volunteer_id = %s""", (hours, world[s], world["sam_id"]))
    for me, other, hours, stranger in (("Alma", "Bruno", 2, "bea_id"), ("Bruno", "Alma", 3, "ann_id")):
        r = api.get("/organizer/hours", headers=world[me[0].lower()]).json()
        people = {p["volunteer_id"]: float(p["hours"]) for p in r["by_volunteer"]}
        assert people[world["sam_id"]] == pytest.approx(hours) and world[stranger] not in people
        events = {e["event"]: float(e["hours"]) for e in r["by_event"]}
        assert events[f"{me} event {TAG}"] == pytest.approx(hours) and f"{other} event {TAG}" not in events


# People --------------------------------------------------------------------
def test_people_are_seen_through_own_events(world):
    a, b = _people(world["a"]), _people(world["b"])
    assert {world["ann_id"], world["sam_id"]} <= set(a) and world["bea_id"] not in a
    assert {world["bea_id"], world["sam_id"]} <= set(b) and world["ann_id"] not in b
    assert a[world["ann_id"]]["email"] == _mail("Ann")


def test_availability_of_a_stranger_cannot_be_changed(world):
    slot = [{"weekday": -1, "start": "00:00", "end": "23:58"}]
    put = lambda who: api.put(f"/organizer/volunteers/{world[who]}/availability", headers=world["a"], json=slot)  # noqa: E731
    now = lambda who: _db("select availability from public.volunteers where id = %s", (world[who],))[0][0]  # noqa: E731
    before = now("bea_id")
    assert put("bea_id").status_code in NO_ACCESS and now("bea_id") == before
    assert put("ann_id").status_code == 200 and now("ann_id") == slot


@pytest.mark.parametrize("link, seen", [("assigned", True), ("pending", True), ("approved", True), ("declined", False), ("imported", True)])
def test_what_links_a_person_to_an_organizer(world, user, link, seen):
    _, vid = user(f"Link{link}")
    ev, day = _event(world["a"], f"Link {link}")
    s = _shift(world["a"], ev, day)
    assert vid not in _people(world["a"])
    if link == "assigned":
        _put_on(s, vid)
    elif link == "imported":
        _link(ev, vid)
    else:
        _ask(s, vid, link)
    assert (vid in _people(world["a"])) is seen
    assert vid not in _people(world["b"])
    found = _as(_claims("Alma", "organizer"), "select id from public.volunteers_organizer where id = %s", (vid,))
    assert len(found) == seen


def test_a_declined_request_takes_the_person_away_again(world, user):
    h, vid = user("Dina")
    ev, day = _event(world["a"], "Decline")
    s = _shift(world["a"], ev, day)
    assert api.post(f"/me/shifts/{s}", headers=h).json() == {"status": "requested"}
    assert vid in _people(world["a"])
    ask = next(j for j in api.get("/organizer/joins", headers=world["a"]).json()["waiting"] if j["shift_id"] == s)
    assert api.post(f"/organizer/joins/{ask['id']}", headers=world["a"], json={"approve": False}).status_code == 200
    assert vid not in _people(world["a"])


def test_candidates_and_auto_assign_use_own_people(world):
    ev, day = _event(world["a"], "Pool")
    s = _shift(world["a"], ev, day)
    mine, strangers = {world["ann_id"], world["sam_id"]}, {world["bea_id"], world["nobody_id"]}
    r = api.get(f"/staff/shifts/{s}/candidates", headers=world["a"])
    assert r.status_code == 200, r.text
    ids = {c["id"] for c in r.json()["candidates"]}
    assert mine <= ids and not strangers & ids
    r = api.post("/organizer/assign", headers=world["a"], json={"event": f"Pool {TAG}", "dry_run": True})
    assert r.status_code == 200, r.text
    ids = {x["volunteer_id"] for x in r.json()["assigned"]}
    assert mine <= ids and not strangers & ids


def test_import_links_people_to_the_event(world):
    ev, _ = _event(world["a"], "Import")
    r = _import(world["a"], ev, "Ines")
    assert r.status_code == 200, r.text
    emails = lambda h: {v["email"] for v in _people(h).values()}  # noqa: E731
    assert _mail("Ines") in emails(world["a"]) and _mail("Ines") not in emails(world["b"])
    assert _db("select count(*) from public.event_volunteers where event_id = %s", (ev,)) == [(1,)]
    # the same person in the other organizer's file: one record, seen by both
    other, _ = _event(world["b"], "Import too")
    assert _import(world["b"], other, "Ines").status_code == 200
    ids = [{i for i, v in _people(h).items() if v["email"] == _mail("Ines")} for h in (world["a"], world["b"])]
    assert ids[0] == ids[1] and len(ids[0]) == 1


# Co-organizers ---------------------------------------------------------------
def test_co_organizer_gains_and_loses_access(world, user):
    a, b = world["a"], world["b"]
    _, vid = user("Coral")
    ev, day = _event(a, "Shared", publish=False)
    s = _shift(a, ev, day)
    _put_on(s, vid)
    body = {"name": f"Shared {TAG}", "starts_on": day, "ends_on": day, "description": "by Bruno"}

    def bruno_has_access():
        got = {ev in _events(b), vid in _people(b), api.put(f"/organizer/events/{ev}", headers=b, json=body).status_code == 200,
               api.get(f"/staff/shifts/{s}/candidates", headers=b).status_code == 200,
               s in {r["shift_id"] for r in api.get("/staff/roster", headers=b).json()["roster"]},
               api.get(f"/organizer/events/{ev}/organizers", headers=b).status_code == 200}
        assert len(got) == 1, "access to some parts only"
        return got.pop()
    assert not bruno_has_access()
    r = _add(a, ev, "Bruno")
    assert r.status_code == 200 and r.json() == {"name": "Bruno Test"}, r.text
    assert bruno_has_access() and _events(b)[ev]["mine"] is True

    alma, bruno = _uid("Alma"), _uid("Bruno")
    got = _organizers(a, ev)
    assert got == {_mail("Alma"): {"id": alma, "name": "Alma Test", "email": _mail("Alma"), "owner": True, "me": True},
                   _mail("Bruno"): {"id": bruno, "name": "Bruno Test", "email": _mail("Bruno"), "owner": False, "me": False}}
    assert {k: v["me"] for k, v in _organizers(b, ev).items()} == {_mail("Alma"): False, _mail("Bruno"): True}

    for h in (a, b):  # the creator stays
        assert api.delete(f"/organizer/events/{ev}/organizers/{alma}", headers=h).status_code in NO_ACCESS
    assert _mail("Alma") in _organizers(a, ev)

    assert api.delete(f"/organizer/events/{ev}/organizers/{bruno}", headers=a).status_code == 200
    assert not bruno_has_access() and set(_organizers(a, ev)) == {_mail("Alma")}


def test_co_organizer_can_add_and_remove_others(world, helper):
    ev, _ = _event(world["a"], "Chain")
    assert _add(world["a"], ev, "Bruno").status_code == 200
    assert _add(world["b"], ev, "Hugo").status_code == 200
    assert set(_organizers(world["a"], ev)) == {_mail("Alma"), _mail("Bruno"), _mail("Hugo")}
    assert api.delete(f"/organizer/events/{ev}/organizers/{helper}", headers=world["b"]).status_code == 200
    assert _mail("Hugo") not in _organizers(world["a"], ev)


def test_organizers_are_closed_to_volunteers_and_coordinators(world):
    path = f"/organizer/events/{world['a_ev']}/organizers"
    for who in ("ann", "coord"):  # both are on this event
        assert api.get(path, headers=world[who]).status_code == 403
        assert api.post(path, headers=world[who], json={"email": _mail("Bruno")}).status_code == 403
        assert api.delete(f"{path}/{_uid('Alma')}", headers=world[who]).status_code == 403
    assert api.get(path).status_code == 401


def test_event_without_its_owner(world, user):
    """The creator's account is gone: the co-organizer and admins go on, nobody else gets in."""
    gone, _ = user("Gary", "organizer")
    ev, day = _event(gone, "Orphan", publish=False)
    _shift(gone, ev, day)
    assert _add(gone, ev, "Bruno").status_code == 200
    _db("delete from auth.users where id = %s", (_uid("Gary"),))
    assert _db("select owner_user_id from public.events where id = %s", (ev,)) == [(None,)]

    body = {"name": f"Orphan {TAG}", "starts_on": day, "ends_on": day}
    assert api.put(f"/organizer/events/{ev}", headers=world["b"], json=body).status_code == 200
    assert _events(world["b"])[ev]["mine"] is True
    assert [o["owner"] for o in _organizers(world["b"], ev).values()] == [False]
    assert api.put(f"/organizer/events/{ev}", headers=world["a"], json=body).status_code in NO_ACCESS
    assert ev not in _events(world["a"])
    assert api.get(f"/organizer/events/{ev}/organizers", headers=world["a"]).status_code in NO_ACCESS
    rename = "update public.events set description = 'x' where id = %s returning id"
    assert len(_as(_claims("Alma", "admin", "aal2"), rename, (ev,))) == 1
    assert _as(_claims("Alma", "organizer"), rename, (ev,)) == []


# Admins --------------------------------------------------------------------
def test_admin_manages_everything(world):
    admin = _claims("Cleo", "admin", "aal2")
    events = [world[k] for k in ("a_ev", "b_ev", "a_draft", "b_draft")]
    seen = {e["id"]: e["mine"] for e in _as(admin, "select public.app_schedule()")[0][0]}
    assert all(seen[e] is True for e in events)
    changed = _as(admin, "update public.events set description = 'x' where id = any(%s::uuid[]) returning id", (events,))
    assert len(changed) == 4
    people = [world[k] for k in ("ann_id", "bea_id", "sam_id", "nobody_id")]
    assert len(_as(admin, "select id from public.volunteers_organizer where id = any(%s::uuid[])", (people,))) == 4
    assert _as(admin, "select count(*) from public.audit_log")[0][0] > 0
    # without the second factor the same person is nobody special
    weak = _claims("Cleo", "admin", "aal1")
    assert _as(weak, "select id from public.events where id = any(%s::uuid[])", ([world["b_draft"]],)) == []


# Straight to the database ------------------------------------------------------
def test_direct_reads_stop_at_own_events(world):
    alma = _claims("Alma", "organizer")
    count = lambda sql, arg: _as(alma, f"select count(*) from public.{sql}", (arg,))[0][0]  # noqa: E731
    for rel, mine, foreign in (("events where id = %s", "a_draft", "b_draft"), ("shifts where event_id = %s", "a_draft", "b_draft"),
                               ("assignments where shift_id = %s", "a_shift", "b_shift"),
                               ("volunteers where id = %s", "ann_id", "bea_id"),
                               ("volunteers_organizer where id = %s", "ann_id", "bea_id")):
        assert count(rel, world[mine]) > 0, rel
        assert count(rel, world[foreign]) == 0, rel
    assert count("events where id = %s", world["b_ev"]) == 1  # published, so everyone may read it
    try:
        assert _as(alma, "select id from public.audit_log limit 1") == []
    except psycopg.errors.InsufficientPrivilege:
        pass


def test_direct_writes_stop_at_own_events(world):
    alma, me, bruno = _claims("Alma", "organizer"), _uid("Alma"), _uid("Bruno")
    owner = "select owner_user_id::text from public.events where id = %s"
    give = "update public.events set owner_user_id = %s where id = %s"
    assert _after_write(alma, give, (bruno, world["a_ev"]), owner, (world["a_ev"],)) == [(me,)]
    assert _after_write(alma, give, (me, world["b_ev"]), owner, (world["b_ev"],)) == [(bruno,)]

    assert _after_write(alma, "insert into public.event_organizers(event_id, user_id) values (%s, %s)", (world["b_ev"], me),
                        "select * from public.event_organizers where event_id = %s", (world["b_ev"],)) == []
    assert _after_write(alma, "update public.events set name = 'taken' where id = %s", (world["b_ev"],),
                        "select name from public.events where id = %s", (world["b_ev"],)) == [(f"Bruno event {TAG}",)]
    # nor by moving an own shift onto the other event
    assert _after_write(alma, "update public.shifts set event_id = %s where id = %s", (world["b_ev"], world["a_shift"]),
                        "select event_id::text from public.shifts where id = %s", (world["a_shift"],)) == [(world["a_ev"],)]
    assert _after_write(alma, "insert into public.assignments(shift_id, volunteer_id) values (%s, %s)", (world["b_shift"], world["ann_id"]),
                        "select * from public.assignments where shift_id = %s and volunteer_id = %s", (world["b_shift"], world["ann_id"])) == []


# Roundabout ways in -------------------------------------------------------------
def test_direct_writes_cannot_reach_other_people(world):
    alma, cleo = _claims("Alma", "organizer"), _claims("Cleo", "coordinator")
    where = lambda sid: [(world[sid],)]  # noqa: E731
    # a shift can't be moved into someone else's event, not by its coordinator either
    for who in (alma, cleo):
        assert str(_after_write(who, "update public.shifts set event_id = %s where id = %s", (world["b_ev"], world["a_shift"]),
                                "select event_id from public.shifts where id = %s", where("a_shift")[0])[0][0]) == world["a_ev"]
    # an organizer can't point a person's record at another account
    before = _db("select auth_user_id from sealed.volunteers where id = %s", (world["ann_id"],))
    for rel in ("public.volunteers", "sealed.volunteers"):
        assert _after_write(alma, f"update {rel} set auth_user_id = null where id = %s", (world["ann_id"],),
                            "select auth_user_id from sealed.volunteers where id = %s", (world["ann_id"],)) == before
    # nobody but staff can be made a coordinator, and notices go only to one's own people
    _, day = world["a_ev"], world["a_day"]
    assert api.post("/organizer/shifts", headers=world["a"], json=_shift_body(world["a_ev"], day, world["bea_id"])).status_code in NO_ACCESS
    for who in (alma, cleo):
        assert _after_write(who, "insert into public.notifications(volunteer_id, kind, title, shift_id) values (%s, 'invite', 'forged', %s)",
                            (world["bea_id"], world["a_shift"]), "select count(*) from public.notifications where title = 'forged'", ()) == [(0,)]
    assert api.post(f"/staff/shifts/{world['a_shift']}/assign", headers=world["a"], json={"volunteer_id": world["bea_id"]}).status_code in NO_ACCESS


def test_a_coordinator_picks_from_that_event_only(world):
    ev, day = _event(world["a"], "Alma other")
    shift = _shift(world["a"], ev, day, coordinator=world["coord_id"])
    ids = lambda h: {p["id"] for p in api.get(f"/staff/shifts/{shift}/candidates", headers=h).json()["candidates"]}  # noqa: E731
    assert world["ann_id"] in ids(world["a"]) and world["ann_id"] not in ids(world["coord"])


def test_namesakes_at_two_organizers_stay_apart(world):
    name = "popescu" + TAG.translate(str.maketrans("0123456789", "ghijklmnop"))  # digits are dropped from names
    sheet = [("files", ("people.csv", f"Nume Prenume,Disponibilitate\nIon {name},Sâmbătă 10-12\n".encode(), "text/csv"))]
    found = []
    for k in "ab":
        r = api.post("/organizer/import", headers=world[k], files=sheet, data={"event_id": world[f"{k}_ev"], "consent": "true"})
        assert r.status_code == 200, r.text
        found.append({i for i, v in _people(world[k]).items() if name in f"{v['first_name']} {v['last_name']}".lower()})
    assert len(found[0]) == len(found[1]) == 1 and found[0] != found[1]
