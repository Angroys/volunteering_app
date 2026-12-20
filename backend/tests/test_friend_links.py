"""Friend invite links, against a local Supabase stack. Skipped without RELAY_LOCAL_STACK=1, see test_api_local.py."""
import os

import pytest

if not os.environ.get("RELAY_LOCAL_STACK"):
    pytest.skip("needs a local Supabase stack", allow_module_level=True)

from test_api_local import TAG, _db, _titles, api, keys, user  # noqa: E402,F401


def _link(h):
    r = api.get("/me/friend-link", headers=h)
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _accept(h, token):
    return api.post(f"/me/friend-link/{token}/accept", headers=h)


def _friends(h):
    return [(f["name"], f["status"]) for f in api.get("/me/friends", headers=h).json()["friends"]]


def test_link_makes_friends(user):  # noqa: F811
    (ana, _), (ben, _) = user("Lana"), user("Lben")
    token = _link(ana)
    assert _link(ana) == token
    assert api.get(f"/public/friend-link/{token}").json() == {"name": "Lana T."}

    for _ in range(2):  # safe to repeat
        r = _accept(ben, token)
        assert r.status_code == 200 and r.json() == {"name": "Lana T."}
    assert _friends(ana) == [("Lben T.", "accepted")] and _friends(ben) == [("Lana T.", "accepted")]
    assert _titles(ana).count("Lben T. accepted your friend request") == 1

    own = _accept(ana, token)
    assert own.status_code == 400 and "your own link" in own.json()["detail"]


def test_new_link_stops_the_old_one(user):  # noqa: F811
    (cat, _), (dan, _) = user("Lcat"), user("Ldan")
    old = _link(cat)
    new = api.post("/me/friend-link", headers=cat).json()["token"]
    assert new != old and _link(cat) == new
    assert api.get(f"/public/friend-link/{old}").status_code == 404
    assert _accept(dan, old).status_code == 404 and _friends(dan) == []
    assert _accept(dan, new).status_code == 200


@pytest.mark.parametrize("asker, answer", [("guest", None), ("host", None), ("guest", False), ("host", False)])
def test_after_a_request_or_a_no(user, asker, answer):  # noqa: F811
    n = f"{asker[0]}{'w' if answer is None else 'n'}"
    people = {"host": user(f"Host{n}"), "guest": user(f"Guest{n}")}
    other = "host" if asker == "guest" else "guest"
    (ask, ask_me), (reply, _) = people[asker], people[other]
    who = f"{other}{n}-{TAG}@example.com"
    assert api.post("/me/friends", headers=ask, json={"who": who}).status_code == 200
    assert [s for _, s in _friends(reply)] == ["pending"]
    if answer is not None:
        api.post(f"/me/friends/{ask_me['self']['id']}", headers=reply, json={"accept": answer})
    assert _accept(people["guest"][0], _link(people["host"][0])).status_code == 200
    for h, _ in people.values():
        assert [s for _, s in _friends(h)] == ["accepted"]


def test_deleted_inviter_and_access(user):  # noqa: F811
    (eve, eve_me), (fin, _) = user("Leve"), user("Lfin")
    token = _link(eve)
    assert api.get("/me/friend-link").status_code == 401
    assert api.post("/me/friend-link").status_code == 401
    assert api.post(f"/me/friend-link/{token}/accept").status_code == 401
    assert api.get("/public/friend-link/nope").status_code == 404
    assert _accept(fin, "nope").status_code == 404
    for role in ("anon", "authenticated"):
        assert _db("select has_table_privilege(%s, 'public.friend_links', 'select')", (role,)) == [(False,)]
    assert _db("select has_function_privilege('anon', 'public.accept_friend_link(text)', 'execute')") == [(False,)]

    vid = eve_me["self"]["id"]
    _db("update public.volunteers set deleted_at = now() where id = %s", (vid,))
    assert api.get(f"/public/friend-link/{token}").status_code == 404
    assert _accept(fin, token).status_code == 404
    assert _db("select 1 from public.friend_links where volunteer_id = %s", (vid,)) == []
