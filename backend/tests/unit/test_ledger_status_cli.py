from datetime import datetime, timezone

from app.application.services.daily_workflow import MIN_HISTORY, DailyWorkflow
from app.application.use_cases.read_daily_forecast import DailyForecastQueries
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
from app.infrastructure.workers.ledger_status import render
from tests.helpers import make_bars


def test_render_summarizes_the_ledger(tmp_path):
    bars = make_bars(MIN_HISTORY + 30)

    class Provider:
        def completed_bars(self, ticker, now):
            return bars

    last = bars[-1].day
    DailyWorkflow(
        Provider(), JsonlForecastLedger(tmp_path / "NVDA.jsonl"),
        clock=lambda: datetime(last.year, last.month, last.day, 23, tzinfo=timezone.utc),
    ).run("NVDA", backfill_days=25)
    text = render(DailyForecastQueries(lambda t: JsonlForecastLedger(tmp_path / f"{t}.jsonl"), ["NVDA"]), "NVDA")
    assert "Lánc: ÉP" in text
    assert "(live)" in text
    assert "+ 1 nap" in text and "+21 nap" in text
    assert "Lefedettség (élő): még nincs adat" in text
    assert "visszamenőleges" in text
