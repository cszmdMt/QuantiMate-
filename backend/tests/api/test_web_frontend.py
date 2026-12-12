from fastapi.testclient import TestClient

from app.infrastructure.config.settings import Settings
from app.main import create_app


def _client(tmp_path, results_dir):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>QuantiMate</html>", encoding="utf-8")
    (dist / "assets" / "app.js").write_text("console.log(1)", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("titok", encoding="utf-8")
    settings = Settings(
        results_dir=results_dir, data_dir=tmp_path / "data", storage_dir=tmp_path, quantimate_dir=tmp_path / "pkg",
        database_file=tmp_path / "t.sqlite", ledger_dir=tmp_path / "ledger", frontend_dir=dist,
    )
    return TestClient(create_app(settings))


def test_spa_routes_assets_and_api_coexist(tmp_path, results_dir):
    with _client(tmp_path, results_dir) as client:
        assert client.get("/").text == "<html>QuantiMate</html>"
        assert client.get("/briefing").text == "<html>QuantiMate</html>"  # kliensoldali útvonal
        assert client.get("/assets/app.js").text == "console.log(1)"
        assert client.get("/api/v1/health").status_code == 200
        assert client.get("/api/v1/nincs-ilyen").status_code == 404


def test_no_path_traversal_outside_the_frontend(tmp_path, results_dir):
    with _client(tmp_path, results_dir) as client:
        response = client.get("/..%2Fsecret.txt")
        assert "titok" not in response.text
