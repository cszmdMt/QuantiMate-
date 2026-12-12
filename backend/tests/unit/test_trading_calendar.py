from datetime import date

from app.domain.value_objects.trading_calendar import is_trading_day, next_trading_day, nyse_holidays


def test_2026_nyse_holidays():
    assert nyse_holidays(2026) == {
        date(2026, 1, 1),
        date(2026, 1, 19),
        date(2026, 2, 16),
        date(2026, 4, 3),   # nagypéntek (húsvét: ápr. 5.)
        date(2026, 5, 25),
        date(2026, 6, 19),
        date(2026, 7, 3),   # július 4. szombat → pénteken zárva
        date(2026, 9, 7),
        date(2026, 11, 26),
        date(2026, 12, 25),
    }


def test_new_year_on_saturday_does_not_close_friday():
    assert date(2021, 12, 31) not in nyse_holidays(2021)
    assert date(2022, 1, 1).weekday() == 5
    assert is_trading_day(date(2021, 12, 31))


def test_next_trading_day_skips_weekend_and_holiday():
    assert next_trading_day(date(2026, 12, 24)) == date(2026, 12, 28)
    assert next_trading_day(date(2026, 12, 11)) == date(2026, 12, 14)
    assert next_trading_day(date(2026, 12, 11), 5) == date(2026, 12, 18)
