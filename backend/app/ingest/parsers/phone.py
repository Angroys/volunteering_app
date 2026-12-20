from __future__ import annotations

import re

import phonenumbers

from app.ingest.models import ParsedField, Warning_

# Moldovan mobiles, the bulk of every sheet, without the slow library check.
_MD_MOBILE = re.compile(r"(?:(?:\+|00)?3730?|0)?(6\d{7}|7[16-9]\d{6})")
_DATE = re.compile(r"\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}-\d\d-\d\d)\s*")
_SEVERAL = re.compile(r"[,;\n|]|\s+/|/\s+|\s(?:sau|si|și|or|and|или|и)\s")


def _one(text: str) -> str | None:
    if _DATE.fullmatch(text):
        return None
    # Excel stored numeric phones as floats: "68490439.0"
    s = re.sub(r"\.0+$", "", text.strip())
    digits = re.sub(r"\D", "", s)
    plus = bool(re.search(r"\+[\s(]*\d", s))
    if m := _MD_MOBILE.fullmatch("+" * plus + digits):
        return f"+373{m[1]}"
    if digits.startswith("00"):
        plus, digits = True, digits[2:]
    if not plus:
        if len(digits) == 8:
            digits = "373" + digits
        elif len(digits) == 9 and digits[0] == "0":
            digits = "373" + digits[1:]
        elif len(digits) < 10:
            return None
    try:
        number = phonenumbers.parse(f"+{digits}")
    except phonenumbers.NumberParseException:
        return None
    # A typed "+" is trusted; without one the digits must make a real number.
    if phonenumbers.is_valid_number(number) or (plus and phonenumbers.is_possible_number(number)):
        return f"+{digits}"
    return None


def parse_phone(raw: str) -> ParsedField:
    raw = (raw or "").strip()
    if not raw or not re.search(r"\w", raw):
        return ParsedField(None, raw)
    # 3.73691E+10: Excel rounded it, the last digits are gone.
    if not re.fullmatch(r"\d([.,]\d+)?E\+?\d+", raw, re.I):
        found = list(dict.fromkeys(p for part in _SEVERAL.split(raw) if (p := _one(part))))
        if len(found) > 1:
            return ParsedField(found[0], raw, Warning_(
                "second_phone", "two phone numbers in a cell, only the first was kept", raw=raw))
        if found:
            return ParsedField(found[0], raw)
    return ParsedField(None, raw, Warning_("unparsed_phone", "phone number not understood, left empty", raw=raw))
