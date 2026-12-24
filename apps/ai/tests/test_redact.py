import pytest

from app.redact import redact


@pytest.mark.parametrize(
    "private",
    [
        "012-345 6789",
        "+60 12-345 6789",
        "60123456789",
        "+60 (0)12 345 6789",
        "0060 12-345 6789",
        "03-1234 5678",
        "+65 9123 4567",
        "０１２３４５６７８９",
        "012–345–6789",  # en dashes
        "012\u200b345\u200b6789",  # invisible characters
        "a.b+c@example.com",
        "900101-14-5678",
        "900101145678",
        "900101 14 5678",
        "4111 1111 1111 1111",
        "012 - 345 6789",
        "+60 - 12 - 345 6789",
        "012/3456789",
        "900101 - 14 - 5678",
        "900101.14.5678",
        "900101/14/5678",
        "4111.1111.1111.1111",
        "ali @ gmail.com",
    ],
)
def test_personal_details_are_removed(private: str) -> None:
    assert redact(f"I am {private}, which card?") == "I am [removed], which card?"


@pytest.mark.parametrize(
    "fine",
    [
        "RM 30,000 - 60,000",
        "30000-60000",
        "60000-100000",
        "100000-150000",
        "RM 120000-150000",
        "income 100000 150000",
        "0 annual fee and 24000 income",
        "18% on RM 5,000 for 24 months",
        "2025 or 2026",
    ],
)
def test_amounts_stay(fine: str) -> None:
    assert redact(fine) == fine


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Ali,012-3456789", "Ali,[removed]"),
        ("call me.012-345 6789", "call me.[removed]"),
        ("tel.03-1234 5678", "tel.[removed]"),
        ("IC,900101-14-5678", "IC,[removed]"),
    ],
)
def test_details_right_after_a_comma_or_full_stop_are_removed(text: str, expected: str) -> None:
    assert redact(text) == expected


def test_two_numbers_in_a_row_are_both_removed() -> None:
    assert redact("012-345 6789 012-345 6780") == "[removed] [removed]"
    assert redact("+60 12-345 6789 or 012-345 6780") == "[removed] or [removed]"
