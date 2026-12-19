"""CSV/XLSX → canonical records. The only public entry point is pipeline.ingest."""
from app.ingest.models import (
    AdapterResult,
    AssignmentRecord,
    ParsedField,
    ShiftRecord,
    Slot,
    VolunteerRecord,
    Warning_,
)
from app.ingest.pipeline import ingest

__all__ = [
    "AdapterResult", "AssignmentRecord", "ParsedField", "ShiftRecord",
    "Slot", "VolunteerRecord", "Warning_", "ingest",
]
