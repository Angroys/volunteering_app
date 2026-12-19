"""Small helpers around Warning_."""
from __future__ import annotations

from app.ingest.models import Warning_


def exception_warning(exc: BaseException, source_file: str, row_index: int | None = None) -> Warning_:
    return Warning_(
        kind="exception",
        message=f"{type(exc).__name__}: {exc}",
        source_file=source_file,
        row_index=row_index,
    )
