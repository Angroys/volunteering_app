"""CLI: grant / revoke roles via Supabase's Admin API.

The admin role is only reachable from here. The service role key is
required; keep it in a local env file, never in the frontend.

Usage:
  python -m app.auth.promote_cli list
  python -m app.auth.promote_cli grant <email> admin|organizer|coordinator|volunteer
  python -m app.auth.promote_cli revoke <email>          # back to 'volunteer'
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROLES = {"admin", "organizer", "coordinator", "volunteer"}


def _load_env() -> None:
    """Auto-load backend/.env when present so CLI invocations don't need `env`."""
    env_file = Path(__file__).resolve().parents[2] / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


_load_env()


def _env(name: str) -> str:
    v = os.environ.get(name)
    if not v:
        print(f"error: {name} is required", file=sys.stderr)
        raise SystemExit(2)
    return v


def _api(path: str, *, method: str = "GET", body: dict | None = None) -> dict:
    url = _env("SUPABASE_URL").rstrip("/") + "/auth/v1" + path
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url, data=data, method=method,
        headers={
            "Content-Type": "application/json",
            "apikey": _env("SUPABASE_SERVICE_ROLE_KEY"),
            "Authorization": f"Bearer {_env('SUPABASE_SERVICE_ROLE_KEY')}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raise SystemExit(f"supabase admin API: {e.code} {e.read().decode()!s}")


def _find_user(email: str) -> dict:
    # The API ignores unknown parameters and returns everyone, so match here.
    # Taking the first result would hand the role to the wrong person.
    wanted, page = email.strip().lower(), 1
    while True:
        users = _api(f"/admin/users?per_page=200&page={page}").get("users") or []
        for u in users:
            if (u.get("email") or "").lower() == wanted:
                return u
        if len(users) < 200:
            raise SystemExit(f"no user with email {email!r}")
        page += 1


def cmd_list(_: list[str]) -> int:
    page = _api("/admin/users?per_page=200")
    rows = []
    for u in page.get("users", []):
        role = (u.get("app_metadata") or {}).get("role", "volunteer")
        rows.append((role, u.get("email") or "-", u.get("id")))
    rows.sort()
    width = max((len(r[0]) for r in rows), default=4)
    for role, email, uid in rows:
        print(f"{role:<{width}}  {email:<40}  {uid}")
    return 0


def cmd_grant(args: list[str]) -> int:
    if len(args) != 2:
        print("usage: grant <email> <role>", file=sys.stderr); return 2
    email, role = args
    if role not in ROLES:
        print(f"role must be one of {sorted(ROLES)}", file=sys.stderr); return 2
    u = _find_user(email)
    meta = u.get("app_metadata") or {}
    meta["role"] = role
    _api(f"/admin/users/{u['id']}", method="PUT",
         body={"app_metadata": meta})
    print(f"granted {role} to {email}")
    return 0


def cmd_revoke(args: list[str]) -> int:
    if len(args) != 1:
        print("usage: revoke <email>", file=sys.stderr); return 2
    email = args[0]
    u = _find_user(email)
    meta = u.get("app_metadata") or {}
    meta["role"] = "volunteer"
    _api(f"/admin/users/{u['id']}", method="PUT",
         body={"app_metadata": meta})
    print(f"revoked role for {email}; now volunteer")
    return 0


COMMANDS = {"list": cmd_list, "grant": cmd_grant, "revoke": cmd_revoke}


def main(argv: list[str]) -> int:
    if not argv or argv[0] not in COMMANDS:
        print(__doc__, file=sys.stderr); return 2
    return COMMANDS[argv[0]](argv[1:])


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
