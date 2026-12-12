"""A SYSTEMS panel mögötti valós állapotszondák (`IHealthProbe` megvalósítások).

Mindegyik gyors és mellékhatásmentes: fájlrendszert és konfigurációt néz,
hálózati hívást nem indít.
"""

from __future__ import annotations

import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from app.domain.ports.providers import ComponentHealth, ComponentState, IHealthProbe
from app.domain.ports.repositories import IExperimentRepository
from app.domain.exceptions import DomainError
from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger

PLACEHOLDER_VALUES = {"", "ide_jon_a_kulcsod", "te@example.com"}


class ApiProbe(IHealthProbe):
    def check(self) -> ComponentHealth:
        return ComponentHealth("api", "api gateway", ComponentState.LIVE, "FastAPI · v1")


VERSION_PATTERN = re.compile(r"""^__version__\s*=\s*["']([^"']+)["']""", re.MULTILINE)


class QuantimateCoreProbe(IHealthProbe):
    """A kutatási mag jelenléte és verziója — szándékosan import NÉLKÜL.

    A `quantimate` csomag a webalkalmazásból nem futhat, ezért a verziót
    lefordított (`.pyd`) módban a generált `core_meta.json`-ból, fejlesztéskor
    pedig a `quantimate/__init__.py` szövegéből olvassuk ki, kódfuttatás nélkül.
    """

    def __init__(self, package_dir: Path) -> None:
        self._package_dir = package_dir
        self._init_file = package_dir / "__init__.py"

    def check(self) -> ComponentHealth:
        meta_file = self._package_dir / "core_meta.json"
        if meta_file.is_file():
            try:
                version = json.loads(meta_file.read_text(encoding="utf-8")).get("version", "?")
                return ComponentHealth("core", "quantimate core", ComponentState.LIVE, f"v{version}")
            except (OSError, ValueError):
                pass
        try:
            source = self._init_file.read_text(encoding="utf-8")
        except OSError:
            if self._package_dir.is_dir() and any(self._package_dir.rglob("*.pyd")):
                return ComponentHealth("core", "quantimate core", ComponentState.LIVE, "v?")
            return ComponentHealth("core", "quantimate core", ComponentState.OFFLINE, "package not found")
        match = VERSION_PATTERN.search(source)
        version = match.group(1) if match else "?"
        return ComponentHealth("core", "quantimate core", ComponentState.LIVE, f"v{version}")


class PublishedResultsProbe(IHealthProbe):
    def __init__(self, repository: IExperimentRepository) -> None:
        self._repository = repository

    def check(self) -> ComponentHealth:
        try:
            runs = self._repository.list_runs()
        except DomainError as error:
            return ComponentHealth("results", "published results", ComponentState.OFFLINE, error.message)
        state = ComponentState.LIVE if runs else ComponentState.OFFLINE
        return ComponentHealth("results", "published results", state, f"{len(runs)} runs")


class MarketDataCacheProbe(IHealthProbe):
    def __init__(self, data_dir: Path) -> None:
        self._data_dir = data_dir

    def check(self) -> ComponentHealth:
        files = list(self._data_dir.glob("*.parquet")) if self._data_dir.is_dir() else []
        if not files:
            return ComponentHealth("market_data", "market data cache", ComponentState.OFFLINE, "no local cache")
        return ComponentHealth("market_data", "market data cache", ComponentState.LIVE, f"{len(files)} files")


class ConfiguredServiceProbe(IHealthProbe):
    """Külső szolgáltatás, amely csak kulcs/kontakt megléte esetén hívható."""

    def __init__(self, component_id: str, name: str, value: str | None) -> None:
        self._component_id = component_id
        self._name = name
        self._value = value

    def check(self) -> ComponentHealth:
        configured = (self._value or "").strip() not in PLACEHOLDER_VALUES
        if configured:
            return ComponentHealth(self._component_id, self._name, ComponentState.ON_CALL, "configured")
        return ComponentHealth(self._component_id, self._name, ComponentState.OFFLINE, "not configured")


class StorageProbe(IHealthProbe):
    def __init__(self, storage_dir: Path) -> None:
        self._storage_dir = storage_dir

    def check(self) -> ComponentHealth:
        writable = self._storage_dir.is_dir() and os.access(self._storage_dir, os.W_OK)
        state = ComponentState.LIVE if writable else ComponentState.OFFLINE
        return ComponentHealth("storage", "runtime storage", state, "writable" if writable else "missing")


_SEVERITY = {ComponentState.LIVE: 0, ComponentState.ON_CALL: 1, ComponentState.OFFLINE: 2}


class ForecastLedgerProbe(IHealthProbe):
    """Él-e a napi előrejelzés MINDEN követett tickerre: van-e napló, és mennyire friss.

    A legrosszabb ticker állapota számít — egyetlen elakadt ticker sem maradhat rejtve.
    """

    def __init__(self, ledger_dir: Path, tickers: list[str], max_age_days: int = 4) -> None:
        self._dir = ledger_dir
        self._tickers = [t.upper() for t in tickers]
        self._max_age = max_age_days

    def _one(self, ticker: str) -> tuple[ComponentState, str]:
        path = self._dir / f"{ticker}.jsonl"
        if not path.exists():
            return ComponentState.OFFLINE, f"{ticker}: not started"
        ledger = JsonlForecastLedger(path)
        chain = ledger.verify()
        if not chain["valid"]:
            # sérült lánc: a napló hitelessége nem garantált — ez sosem lehet „élő”
            return ComponentState.OFFLINE, f"{ticker}: chain broken at #{chain['broken_at']}"
        origins = [r["origin_date"] for r in ledger.read() if r.get("type") == "prediction" and r.get("origin_date")]
        if not origins:
            return ComponentState.OFFLINE, f"{ticker}: empty"
        last_origin = max(origins)
        age = (date.today() - date.fromisoformat(last_origin)).days
        state = ComponentState.LIVE if age <= self._max_age else ComponentState.ON_CALL
        return state, f"{ticker} {last_origin}"

    def check(self) -> ComponentHealth:
        results = [self._one(ticker) for ticker in self._tickers]
        if not results:
            return ComponentHealth("daily_forecast", "daily forecast", ComponentState.OFFLINE, "no tickers configured")
        worst = max((state for state, _ in results), key=_SEVERITY.__getitem__)
        return ComponentHealth("daily_forecast", "daily forecast", worst, " · ".join(detail for _, detail in results))


class SchedulerHeartbeatProbe(IHealthProbe):
    """Lefutott-e az ütemezett napi feladat: a feladat által írt életjel-fájlból."""

    def __init__(self, heartbeat_file: Path, max_age_hours: int = 30, tickers: list[str] | None = None) -> None:
        self._file = heartbeat_file
        self._max_age = timedelta(hours=max_age_hours)
        self._tickers = [t.upper() for t in tickers] if tickers else None

    def check(self) -> ComponentHealth:
        if not self._file.exists():
            return ComponentHealth("scheduler", "daily scheduler", ComponentState.OFFLINE, "no run yet")
        try:
            beat = json.loads(self._file.read_text(encoding="utf-8"))
            finished = datetime.fromisoformat(beat["finished_at"])
        except (OSError, ValueError, KeyError):
            return ComponentHealth("scheduler", "daily scheduler", ComponentState.OFFLINE, "unreadable heartbeat")
        per_ticker = beat.get("tickers")
        if self._tickers and isinstance(per_ticker, dict):
            return self._check_tickers(per_ticker)
        if not beat.get("ok", False):
            return ComponentHealth("scheduler", "daily scheduler", ComponentState.OFFLINE, f"last run failed: {finished:%Y-%m-%d %H:%M}")
        fresh = datetime.now(timezone.utc) - finished <= self._max_age
        state = ComponentState.LIVE if fresh else ComponentState.ON_CALL
        return ComponentHealth("scheduler", "daily scheduler", state, f"last run: {finished:%Y-%m-%d %H:%M} UTC")

    def _check_tickers(self, per_ticker: dict) -> ComponentHealth:
        """Tickerenként: hibás futás → OFFLINE, elmaradt (régi vagy hiányzó) → ON CALL."""
        now = datetime.now(timezone.utc)
        failed, stale, newest = [], [], None
        for ticker in self._tickers:
            entry = per_ticker.get(ticker)
            try:
                finished = datetime.fromisoformat(entry["finished_at"])
            except (TypeError, KeyError, ValueError):
                stale.append(f"{ticker}: no run")
                continue
            newest = max(newest, finished) if newest else finished
            if not entry.get("ok", False):
                failed.append(f"{ticker}: failed {finished:%Y-%m-%d %H:%M}")
            elif now - finished > self._max_age:
                stale.append(f"{ticker}: last {finished:%Y-%m-%d %H:%M}")
        if failed:
            return ComponentHealth("scheduler", "daily scheduler", ComponentState.OFFLINE, " · ".join(failed + stale))
        if stale:
            return ComponentHealth("scheduler", "daily scheduler", ComponentState.ON_CALL, " · ".join(stale))
        return ComponentHealth("scheduler", "daily scheduler", ComponentState.LIVE, f"last run: {newest:%Y-%m-%d %H:%M} UTC · {len(self._tickers)} ticker")
