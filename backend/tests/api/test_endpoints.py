import pytest
from fastapi.testclient import TestClient

from app.infrastructure.config.settings import Settings
from app.main import create_app


@pytest.fixture()
def client(results_dir, tmp_path):
    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg" / "__init__.py").write_text('__version__ = "9.9.9"\n', encoding="utf-8")
    settings = Settings(
        results_dir=results_dir,
        data_dir=tmp_path / "data",
        storage_dir=tmp_path,
        quantimate_dir=tmp_path / "pkg",
        database_file=tmp_path / "test.sqlite",
        ledger_dir=tmp_path / "ledger",
        gemini_api_key="ide_jon_a_kulcsod",
        sec_contact_email="valaki@example.org",
    )
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def test_health_reports_components(client):
    body = client.get("/api/v1/health").json()
    states = {c["id"]: c["state"] for c in body["components"]}
    assert states["api"] == "live"
    core = next(c for c in body["components"] if c["id"] == "core")
    assert core["detail"] == "v9.9.9"
    assert states["results"] == "live"
    assert states["market_data"] == "offline"
    assert states["gemini"] == "offline"  # a .env.example helyőrzője nem számít beállításnak
    assert states["sec"] == "on_call"
    assert body["status"] == "degraded"
    assert body["linked"] == sum(1 for s in states.values() if s != "offline")


def test_list_and_compare_experiments(client):
    listing = client.get("/api/v1/experiments").json()
    assert [e["id"] for e in listing] == ["runA"]
    assert listing[0]["schema_version"] == 3

    comparison = client.get("/api/v1/experiments/runA/comparison").json()
    price = comparison["bands"][0]
    assert price["loss_metric"] == "MAPE %"
    assert price["lower_loss_version"] == "V8.5"
    assert price["pairs"][1]["losses"] == {"V8": 4.0, "V8.5": 3.0}


def test_unknown_experiment_returns_structured_404(client):
    response = client.get("/api/v1/experiments/nope/comparison")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_model_selection_endpoint(client):
    body = client.get("/api/v1/experiments/runA/selection").json()
    price = next(b for b in body["bands"] if b["key"] == "price_h01")
    v85 = next(v for v in price["versions"] if v["version"] == "V8.5")
    assert v85["trees"] == {"0": 1, "400": 1, "1600": 1}
    assert v85["median_trees"] == 400
    assert list(v85["arms"]) == ["earnings", "naive"]
    assert client.get("/api/v1/experiments/nope/selection").status_code == 404


def test_calibration_endpoint_averages_seeds_within_pairs(client):
    body = client.get("/api/v1/experiments/runA/calibration").json()
    price = next(b for b in body["bands"] if b["key"] == "price_h01")
    v85 = next(v for v in price["versions"] if v["version"] == "V8.5")
    # 1. pár: 1 találat; 2. pár: (0 + 1) / 2 → arány (1 + 0.5) / 2 = 0.75; a sikertelen futás kimarad
    assert v85["calibrated_90"]["pairs"] == 2
    assert v85["calibrated_90"]["rate"] == pytest.approx(0.75)
    assert v85["raw_90"]["rate"] == pytest.approx(0.25)
    assert all(b["key"] != "volatility_h05" for b in body["bands"])


def test_journal_crud_and_stats(client):
    created = client.post(
        "/api/v1/journal/trades",
        json={"ticker": "nvda", "side": "long", "entry_date": "2025-01-02", "entry_price": 100, "quantity": 10, "stop_price": 95},
    )
    assert created.status_code == 201
    trade = created.json()
    assert trade["ticker"] == "NVDA" and trade["is_open"] is True

    closed = client.patch(f"/api/v1/journal/trades/{trade['id']}/close", json={"exit_date": "2025-01-09", "exit_price": 110})
    assert closed.json()["r_multiple"] == pytest.approx(2.0)

    stats = client.get("/api/v1/journal/stats").json()
    assert stats["closed"] == 1 and stats["win_rate"] == 1.0

    invalid = client.post(
        "/api/v1/journal/trades",
        json={"ticker": "NVDA", "side": "long", "entry_date": "2025-01-02", "entry_price": 100, "quantity": 1, "stop_price": 120},
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "validation_error"

    assert client.delete(f"/api/v1/journal/trades/{trade['id']}").status_code == 204
    assert client.delete(f"/api/v1/journal/trades/{trade['id']}").status_code == 404


def test_alert_rules_crud(client):
    created = client.post("/api/v1/alerts/rules", json={"kind": "volatility_above", "ticker": "nvda", "threshold": 0.03})
    assert created.status_code == 201
    rule = created.json()
    assert rule["ticker"] == "NVDA" and rule["enabled"] is True

    duplicate = client.post("/api/v1/alerts/rules", json={"kind": "volatility_above", "ticker": "NVDA", "threshold": 0.03})
    assert duplicate.status_code == 422

    toggled = client.patch(f"/api/v1/alerts/rules/{rule['id']}", json={"enabled": False})
    assert toggled.json()["enabled"] is False
    assert [r["id"] for r in client.get("/api/v1/alerts/rules").json()] == [rule["id"]]

    assert client.post("/api/v1/alerts/rules", json={"kind": "earnings_soon"}).status_code == 422
    assert client.delete(f"/api/v1/alerts/rules/{rule['id']}").status_code == 204
    assert client.get("/api/v1/alerts/rules").json() == []


def test_daily_endpoints_are_404_before_the_first_run(client):
    assert client.get("/api/v1/forecasts/NVDA/latest").status_code == 404
    assert client.get("/api/v1/briefing/NVDA").status_code == 404
    assert client.get("/api/v1/ledger/status").status_code == 404
    # nem engedélyezett vagy veszélyes ticker sem jut el a fájlrendszerig
    assert client.get("/api/v1/forecasts/..%2F..%2Fsecret/latest").status_code == 404
    assert client.get("/api/v1/briefing/AAPL").status_code == 404


def test_daily_endpoints_serve_the_ledger(client, tmp_path):
    from datetime import datetime, timezone

    from app.application.services.daily_workflow import MIN_HISTORY, DailyWorkflow
    from app.infrastructure.persistence.jsonl_forecast_ledger import JsonlForecastLedger
    from tests.helpers import make_bars

    bars = make_bars(MIN_HISTORY + 30)

    class Provider:
        def completed_bars(self, ticker, now):
            return bars

    last = bars[-1].day
    ledger = JsonlForecastLedger(tmp_path / "ledger" / "NVDA.jsonl")
    DailyWorkflow(Provider(), ledger, clock=lambda: datetime(last.year, last.month, last.day, 23, tzinfo=timezone.utc)).run(
        "NVDA", backfill_days=25
    )

    forecast = client.get("/api/v1/forecasts/NVDA/latest").json()
    assert forecast["origin_date"] == last.isoformat() and forecast["mode"] == "live"
    one_day = forecast["horizons"][0]
    assert set(one_day["quantiles"]) == {"0.05", "0.25", "0.5", "0.75", "0.95"}
    assert one_day["quantiles"]["0.5"] == pytest.approx(forecast["origin_price"])
    assert one_day["conformal"]["lower_90"] < forecast["origin_price"] < one_day["conformal"]["upper_90"]
    assert forecast["horizons"][1]["conformal"] is None

    brief = client.get("/api/v1/briefing/NVDA").json()
    assert brief["regime"] is None and brief["events"] == []
    assert [h["horizon"] for h in brief["horizons"]] == [1, 5, 21]

    status = client.get("/api/v1/ledger/status").json()
    assert status["chain"]["valid"] is True
    assert status["coverage"] is None  # élő visszamérés még nincs — a backfill nem számít élőnek
    assert status["coverage_retro"]["realized"] > 0
    assert status["entries"][-1]["mode"] == "live" and status["entries"][0]["mode"] == "backfill"
    surface = client.get("/api/v1/ledger/surface?ticker=NVDA").json()
    assert surface["horizons"] == [1, 5, 21]
    assert len(surface["days"]) == len(status["entries"])
    assert all(len(day["sigma"]) == 3 and day["sigma"][0] < day["sigma"][2] for day in surface["days"])
    assert all(day["regime"] is None for day in surface["days"])  # dúsítás nélkül nincs rezsim — nem találunk ki
    assert client.get("/api/v1/ledger/surface?ticker=ZZZZ").status_code == 404
    records = [entry["record"] for entry in status["entries"]]
    assert records == sorted(records) and len(set(records)) == len(records)
    assert 0 <= records[0] and records[-1] < status["chain"]["records"]

    health = {c["id"]: c["state"] for c in client.get("/api/v1/health").json()["components"]}
    assert "daily_forecast" in health


def test_alert_evaluation_is_honest_without_ledger(client):
    created = client.post("/api/v1/alerts/rules", json={"kind": "drift_alarm"}).json()
    evaluation = client.get("/api/v1/alerts/evaluation").json()
    assert [(e["rule"]["id"], e["status"]) for e in evaluation] == [(created["id"], "no_data")]
    assert client.get("/api/v1/alerts/events").json() == []


def test_tickers_lists_configured_symbols_honestly(client):
    listing = client.get("/api/v1/tickers").json()
    assert listing and all(item["as_of"] is None for item in listing)
    assert listing[0]["ticker"] == "NVDA"
