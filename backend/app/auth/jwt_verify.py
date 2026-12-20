"""Supabase JWT verification.

Supabase signs session JWTs with HS256 using the project's JWT secret, or with
RS256 using the project's JWKS. We accept either: HS when SUPABASE_JWT_SECRET
is set (local/dev), JWKS when SUPABASE_JWKS_URL is set (prod).
"""
from __future__ import annotations

import json
import os
import time
import urllib.request
from dataclasses import dataclass
from functools import lru_cache

import jwt  # pyjwt


@dataclass(slots=True)
class Caller:
    sub: str                 # auth.users.id
    role: str                # app_metadata.role: 'organizer' | 'coordinator' | 'volunteer'
    email: str | None
    email_verified: bool
    mfa_verified: bool
    raw_claims: dict


def _signing_key(kid: str) -> dict:
    """Supabase rotates keys, so an unknown one means a refetch, at most once a minute."""
    minute = int(time.time() // 60)
    for jwks in (_jwks(), _jwks(minute)):
        for k in jwks["keys"]:
            if k["kid"] == kid:
                return k
    raise PermissionError("jwt: unknown signing key")


@lru_cache(maxsize=2)
def _jwks(minute: int = 0) -> dict:
    url = os.environ["SUPABASE_JWKS_URL"]
    with urllib.request.urlopen(url, timeout=5) as resp:
        return json.loads(resp.read())


def verify_jwt(token: str) -> Caller:
    audience = os.environ.get("SUPABASE_JWT_AUD", "authenticated")
    secret = os.environ.get("SUPABASE_JWT_SECRET")
    if secret:
        claims = jwt.decode(
            token, secret,
            algorithms=["HS256"],
            audience=audience,
        )
    else:
        header = jwt.get_unverified_header(token)
        kid, alg = header["kid"], header.get("alg", "ES256")
        algo_cls = {
            "RS256": jwt.algorithms.RSAAlgorithm,
            "ES256": jwt.algorithms.ECAlgorithm,
        }.get(alg)
        if algo_cls is None:
            raise PermissionError(f"jwt: unsupported alg {alg!r}")
        jwk = _signing_key(kid)
        key = algo_cls.from_jwk(json.dumps(jwk))
        claims = jwt.decode(
            token, key,
            algorithms=[alg],
            audience=audience,
        )

    sub = claims.get("sub")
    if not sub:
        raise PermissionError("jwt: missing sub")
    role = (claims.get("app_metadata") or {}).get("role") or "volunteer"
    if role not in {"admin", "organizer", "coordinator", "volunteer"}:
        raise PermissionError(f"jwt: unknown role {role!r}")

    email = claims.get("email")
    email_verified = bool(claims.get("email_verified")
                          or (claims.get("user_metadata") or {}).get("email_verified"))
    amr = claims.get("amr") or []
    mfa_verified = any(entry.get("method") == "totp" for entry in amr)

    # Hard rule for sensitive roles: email must be verified.
    if role in {"admin", "organizer", "coordinator"} and not email_verified:
        raise PermissionError(f"email not verified for role {role!r}")
    # Admin must also have MFA.
    if role == "admin" and not mfa_verified:
        raise PermissionError("admin requires MFA (TOTP)")

    return Caller(sub=sub, role=role, email=email,
                  email_verified=email_verified, mfa_verified=mfa_verified,
                  raw_claims=claims)
