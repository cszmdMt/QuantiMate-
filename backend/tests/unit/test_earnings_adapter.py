from datetime import date

from app.infrastructure.quantimate.earnings_adapter import EarningsCalendar, estimate_next_from_history

# Negyedéves ütem (kb. 91 nap) egy rövid, előzetes bejelentéssel közte.
HISTORY = [
    date(2025, 2, 26), date(2025, 5, 28), date(2025, 8, 27), date(2025, 9, 15),
    date(2025, 11, 19), date(2026, 2, 25), date(2026, 5, 27), date(2026, 8, 26),
]


def test_estimate_uses_median_quarterly_gap_and_skips_short_gaps():
    estimate = estimate_next_from_history(HISTORY, date(2026, 9, 1))
    assert estimate is not None
    assert date(2026, 11, 20) <= estimate <= date(2026, 11, 30)


def test_estimate_rolls_forward_past_the_as_of_date():
    estimate = estimate_next_from_history(HISTORY, date(2026, 12, 12))
    assert estimate > date(2026, 12, 12)


def test_too_little_history_gives_no_estimate():
    assert estimate_next_from_history(HISTORY[:2], date(2026, 1, 1)) is None


def test_unsupported_ticker_returns_none(tmp_path):
    assert EarningsCalendar(tmp_path).next_event("AAPL", date(2026, 12, 12)) is None


def test_missing_sec_email_means_no_estimate_not_an_error(monkeypatch, tmp_path):
    from datetime import date

    from app.infrastructure.quantimate.earnings_adapter import EarningsCalendar

    monkeypatch.delenv("SEC_CONTACT_EMAIL", raising=False)
    calendar = EarningsCalendar(tmp_path)
    monkeypatch.setattr(calendar, "_from_yahoo", lambda as_of: None)
    assert calendar.next_event("NVDA", date(2026, 12, 11)) is None
