"""A `quantimate` adatrétegének adaptere (`IDailyBarsProvider`).

FONTOS: a `quantimate` csomagot itt CSAK függvényen belül importáljuk, így a
webes API folyamata soha nem tölti be — kizárólag a napi feladat (CLI) hívja.
A mag `fetch_ohlcv`-je a Yahoo napi adatait osztalék/split-korrigáltan adja,
és a `data/` cache-t használja (aznapi fájlból hálózat nélkül tölt).
"""

from __future__ import annotations

from datetime import datetime, time
from pathlib import Path
from zoneinfo import ZoneInfo

from app.domain.entities.daily_forecast import DailyBar
from app.domain.exceptions import DataUnavailableError
from app.domain.ports.providers import IDailyBarsProvider

NEW_YORK = ZoneInfo("America/New_York")
# A záróár a 16:00-s zárás után kb. negyedórával tekinthető véglegesnek.
SESSION_FINAL = time(16, 15)


def drop_unfinished(bars: list[DailyBar], now: datetime) -> list[DailyBar]:
    """Eldobja a még futó (vagy jövőbeli) kereskedési napot."""
    local = now.astimezone(NEW_YORK)
    today = local.date()
    finished_today = local.time() >= SESSION_FINAL
    return [bar for bar in bars if bar.day < today or (bar.day == today and finished_today)]


class QuantimateDailyBars(IDailyBarsProvider):
    def __init__(self, cache_dir: Path, years: int = 10) -> None:
        self._cache_dir = cache_dir
        self._years = years

    def completed_bars(self, ticker: str, now: datetime) -> list[DailyBar]:
        from quantimate.data.data import fetch_ohlcv  # szándékosan lusta import

        # force_refresh: az aznapi (pl. reggeli) cache még nem tartalmazza az esti záróárat.
        frame = fetch_ohlcv(ticker, years=self._years, cache_dir=self._cache_dir, force_refresh=True)
        prefix = ticker.replace("^", "").replace("=", "_")
        columns = {name: f"{prefix}_{name}" for name in ("Open", "High", "Low", "Close")}
        missing = [column for column in columns.values() if column not in frame.columns]
        if missing:
            raise DataUnavailableError(f"{ticker}: hiányzó oszlopok az adatban: {missing}")
        bars = []
        for day, row in frame.iterrows():
            values = [float(row[columns[name]]) for name in ("Open", "High", "Low", "Close")]
            if any(value != value or value <= 0 for value in values):  # NaN vagy nem pozitív
                continue
            bars.append(DailyBar(day.date(), *values))
        return drop_unfinished(bars, now)
