"""Optional LLM fallback for columns the heuristic sniffer couldn't label.

Talks to an OpenAI-compatible endpoint (vLLM / Ollama / llama.cpp). When the
endpoint is unreachable or TGV_INGEST_LLM is unset, this returns {} and the
pipeline continues on heuristics alone.
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request

from app.ingest.sniffer import ColumnPick, load_schema

DEFAULT_URL = os.environ.get("TGV_INGEST_LLM_URL", "http://localhost:8800/v1")
DEFAULT_MODEL = os.environ.get("TGV_INGEST_LLM_MODEL", "MiniCPM5-15B-A2.5B")
DEFAULT_KEY = os.environ.get("TGV_INGEST_LLM_API_KEY", "sk-local")


def _available() -> bool:
    if os.environ.get("TGV_INGEST_LLM", "0") == "0":
        return False
    try:
        with urllib.request.urlopen(f"{DEFAULT_URL.rstrip('/')}/models", timeout=2):
            return True
    except Exception:
        return False


def map_unknown_columns(
    header: list[str],
    sample_rows: list[list[str]],
    missing: list[str],
    already_picked: dict[str, ColumnPick],
) -> dict[str, int]:
    """Return {field: column_index} for fields in `missing` the model can place."""
    if not missing or not _available():
        return {}
    width = max([len(r) for r in sample_rows] + [len(header)])
    cols = []
    for ci in range(width):
        samples = [r[ci] for r in sample_rows[:8] if ci < len(r) and r[ci].strip()]
        cols.append({
            "col": ci,
            "header": header[ci] if ci < len(header) else "",
            "samples": samples[:5],
        })
    schema = load_schema()
    fields_spec = {f: schema[f] for f in missing if f in schema}
    used = {p.index for p in already_picked.values()}
    sys_prompt = (
        "You map table columns to canonical fields. Reply strict JSON of shape "
        "{\"<field>\": <col_index>, ...} only for fields you are confident about. "
        "Skip fields you cannot place. Do not pick a column already used."
    )
    user = json.dumps({
        "fields": fields_spec,
        "already_used_columns": sorted(used),
        "columns": cols,
    }, ensure_ascii=False)
    body = json.dumps({
        "model": DEFAULT_MODEL,
        "temperature": 0,
        "max_tokens": 200,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": sys_prompt},
            {"role": "user", "content": user},
        ],
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{DEFAULT_URL.rstrip('/')}/chat/completions",
        data=body,
        headers={"Content-Type": "application/json",
                 "Authorization": f"Bearer {DEFAULT_KEY}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        content = payload["choices"][0]["message"]["content"]
        parsed = json.loads(content)
    except (urllib.error.URLError, TimeoutError, KeyError, ValueError):
        return {}
    out: dict[str, int] = {}
    for f, ci in parsed.items():
        if f in missing and isinstance(ci, int) and 0 <= ci < width and ci not in used:
            out[f] = ci
            used.add(ci)
    return out
