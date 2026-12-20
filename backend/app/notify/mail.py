"""Sign-up links by email for people who came in through an import."""
from __future__ import annotations

import hashlib
import logging
import os
import secrets
import smtplib
import ssl
import time
from email.message import EmailMessage

import psycopg
from psycopg.rows import dict_row

log = logging.getLogger(__name__)
TIME_LIMIT = 25  # seconds; the server function is stopped at 60

SUBJECT = "Relay: contul tău de voluntar / ваш аккаунт волонтёра"
BODY = """Salut{name},

Organizatorii te-au trecut pe lista de voluntari din Relay. Creează-ți contul ca să vezi turele și permisul QR:
{link}

Здравствуйте{name}!
Организаторы добавили вас в список волонтёров в Relay. Создайте аккаунт, чтобы видеть свои смены и QR-пропуск:
{link}

Hi{name},
The organizers added you to their volunteer list in Relay. Create your account to see your shifts and QR pass:
{link}

Linkul e personal, nu-l da mai departe. / Ссылка личная, не пересылайте её. / The link is personal, please don't share it.
"""


def configured() -> bool:
    return all(os.environ.get(k) for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM"))


def _server() -> smtplib.SMTP:
    host, port = os.environ["SMTP_HOST"], int(os.environ.get("SMTP_PORT", "465"))
    tls = ssl.create_default_context()
    if port == 465:
        server: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=15, context=tls)
    else:
        server = smtplib.SMTP(host, port, timeout=15)
        server.starttls(context=tls)
    server.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
    return server


def _letter(to: str, first_name: str | None, token: str) -> EmailMessage:
    link = f"{os.environ.get('APP_URL', 'https://www.arrakis.digital')}/signup?invite={token}"
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = os.environ["MAIL_FROM"], to, SUBJECT
    msg.set_content(BODY.format(name=f" {first_name}" if first_name else "", link=link))
    return msg


def _put_back(conn: psycopg.Connection, rows: list[dict], wait: bool) -> None:
    """Letters that were taken but never tried keep their three tries."""
    conn.execute("""update public.account_invites set tries = tries - 1, taken_at = case when %s then taken_at end
                     where volunteer_id = any(%s) and sent_at is null""", (wait, [r["volunteer_id"] for r in rows]))


def send_waiting(db_url: str) -> dict[str, int]:
    """Send up to 30 letters. One that fails is tried again, three times in all."""
    stop = time.monotonic() + TIME_LIMIT
    done = {"sent": 0, "failed": 0}
    if not configured():
        return done
    with psycopg.connect(db_url, row_factory=dict_row, prepare_threshold=None, autocommit=True) as conn:
        rows = conn.execute("select * from public.take_invite_batch()").fetchall()
        if not rows:
            return done
        try:
            server = _server()
        except (OSError, smtplib.SMTPException) as e:
            log.warning("mail server refused: %s", type(e).__name__)
            _put_back(conn, rows, wait=True)
            return {"sent": 0, "failed": len(rows)}
        with server:
            for i, row in enumerate(rows):
                if time.monotonic() > stop:
                    _put_back(conn, rows[i:], wait=False)
                    break
                token = secrets.token_urlsafe(32)
                conn.execute("update public.account_invites set token_hash = %s where volunteer_id = %s",
                             (hashlib.sha256(token.encode()).hexdigest(), row["volunteer_id"]))
                try:
                    server.send_message(_letter(row["email"], row["first_name"], token))
                except (OSError, ValueError, smtplib.SMTPException) as e:
                    log.warning("letter failed: %s", type(e).__name__)
                    done["failed"] += 1
                    if isinstance(e, smtplib.SMTPServerDisconnected) or not isinstance(e, (smtplib.SMTPException, ValueError)):
                        _put_back(conn, rows[i + 1:], wait=True)  # the connection is gone for all of them
                        break
                    continue
                conn.execute("update public.account_invites set sent_at = now() where volunteer_id = %s", (row["volunteer_id"],))
                done["sent"] += 1
    return done
