"""Removes personal details from what visitors type, before it leaves for Google."""

import re
import unicodedata

REMOVED = "[removed]"

# Digits may be split by a space, dash, dot or bracket. Numbers starting in the middle of an amount,
# such as the "000" in "RM 30,000", never count as a phone number.
_START = r"(?<![\d,.])"
_GAP = r"[ .()-]{0,2}"
_PRIVATE = re.compile(
    "|".join(
        [
            r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+",  # email address
            _START + r"\d{6}[- ]?\d{2}[- ]?\d{4}(?!\d)",  # Malaysian IC number
            _START + r"(?:\d{4}[- ]?){3}\d{4}(?!\d)",  # payment card
            _START + rf"\(?0[1-9](?:{_GAP}\d){{7,9}}(?!\d)",  # phone, as dialled in Malaysia
            # phone with a country code: +65 9123 4567, 60 12-345 6789, 0060 (0)12 345 6789
            _START + rf"(?:\+|00|60{_GAP}(?:0\)? ?)?)[1-9](?:{_GAP}\d){{7,11}}(?!\d)",
            r"\d{9,}",  # any other long number
        ]
    )
)


def _plain(text: str) -> str:
    """Turns look-alike characters into ordinary ones, and drops invisible ones."""
    plain = []
    for character in unicodedata.normalize("NFKC", text):
        category = unicodedata.category(character)
        if category != "Cf":
            plain.append("-" if category == "Pd" else character)
    return "".join(plain)


def redact(text: str) -> str:
    return _PRIVATE.sub(REMOVED, _plain(text))
