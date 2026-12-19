"""python -m app.ingest.cli path/to/file.csv [more.csv ...]

Prints an AdapterResult as JSON to stdout. One command, no flags. Suitable
for the pptx "starts with a single command" requirement.
"""
from __future__ import annotations

import dataclasses
import json
import sys
from datetime import datetime, time
from pathlib import Path

from app.ingest.pipeline import ingest, ingest_many


def _default(obj):
    if dataclasses.is_dataclass(obj):
        return dataclasses.asdict(obj)
    if isinstance(obj, (datetime, time)):
        return obj.isoformat()
    if isinstance(obj, Path):
        return str(obj)
    raise TypeError(f"not serializable: {type(obj)}")


def main(argv: list[str]) -> int:
    if not argv:
        print("usage: python -m app.ingest.cli <file> [file ...]", file=sys.stderr)
        return 2
    result = ingest(path=argv[0]) if len(argv) == 1 else ingest_many(argv)
    json.dump(dataclasses.asdict(result), sys.stdout, default=_default,
              ensure_ascii=False, indent=2)
    print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
