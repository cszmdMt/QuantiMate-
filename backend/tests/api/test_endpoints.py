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
