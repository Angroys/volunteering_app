"""Web push: reaches a phone or browser with Relay closed."""
from __future__ import annotations

import json
import logging
import os
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import psycopg
from psycopg.rows import dict_row
from pywebpush import WebPushException, webpush

from app.notify.text import translate

log = logging.getLogger(__name__)

PAGES = {
    "friend": "/volunteer/friends", "split_request": "/volunteer/split-shift", "swap_request": "/volunteer/swap-shift",
    "left": "/coordinator", "help": "/coordinator", "coordinating": "/coordinator",
    "join": "/organizer/access-requests", "joined": "/volunteer/my-events",
    "access": "/organizer/access-requests", "understaffed": "/organizer/shifts",
}


def configured() -> bool:
    return bool(os.environ.get("VAPID_PUBLIC_KEY") and os.environ.get("VAPID_PRIVATE_KEY"))


def _page(kind: str, role: str) -> str:
    if kind == "access" and role == "admin":
        return "/admin"
    return PAGES.get(kind) or ("/coordinator" if role == "coordinator" else "/volunteer/notifications")


def _send(row: dict[str, Any]) -> str:
    title, body = translate(row["kind"], row["title"], row["body"], row["lang"])
    try:
        webpush(
            {"endpoint": row["endpoint"], "keys": {"p256dh": row["p256dh"], "auth": row["auth"]}},
            json.dumps({"title": title, "body": body or "", "url": _page(row["kind"], row["role"])}),
            vapid_private_key=os.environ["VAPID_PRIVATE_KEY"],
            vapid_claims={"sub": os.environ.get("APP_URL", "https://www.arrakis.digital")},
            ttl=6 * 3600, timeout=10,
        )
        return "sent"
    except WebPushException as e:
        status = e.response.status_code if e.response is not None else None
        if status in (404, 410):  # the browser dropped this subscription
            return "gone"
        log.warning("push failed with status %s", status)
    except Exception as e:  # one bad device must not stop the others
        log.warning("push failed: %s", type(e).__name__)
    return "failed"


def send_waiting(db_url: str) -> dict[str, int]:
    """Send everything due. Runs as the owner; only /internal/push calls it.

    A batch is marked before sending, so an overlapping call can't send it
    twice. A push that fails is not repeated; it is still in the inbox.
    """
    if not configured():
        return {"sent": 0, "gone": 0, "failed": 0}
    with psycopg.connect(db_url, row_factory=dict_row, prepare_threshold=None) as conn:
        rows = conn.execute("select * from public.take_push_batch()").fetchall()
    with ThreadPoolExecutor(16) as pool:
        results = list(pool.map(_send, rows))
    if gone := [r["subscription"] for r, res in zip(rows, results) if res == "gone"]:
        with psycopg.connect(db_url, prepare_threshold=None) as conn:
            conn.execute("delete from public.push_subscriptions where id = any(%s)", (gone,))
    return {k: results.count(k) for k in ("sent", "gone", "failed")}
