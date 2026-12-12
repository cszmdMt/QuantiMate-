"""Keményített (.exe) mód, RAM-alapú AES-256-GCM VFS, TrustedHost és token-védelem tesztjei."""

import json
import secrets
import sys
import zlib

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi.testclient import TestClient

from app.infrastructure.config import paths
from app.infrastructure.config.settings import Settings
from app.infrastructure.health_probes import QuantimateCoreProbe
from app.main import create_app
from app.presentation.web_frontend import PAK_AAD


def _build_pak(pak_path, files: dict[str, tuple[bytes, str]]) -> bytes:
    key = secrets.token_bytes(32)
    nonce = secrets.token_bytes(12)
    payload = {rel: {"hex": data.hex(), "mime": mime} for rel, (data, mime) in files.items()}
    compressed = zlib.compress(json.dumps(payload).encode("utf-8"))
    pak_path.write_bytes(nonce + AESGCM(key).encrypt(nonce, compressed, PAK_AAD))
    return key


def test_hardened_mode_blocks_docs_enforces_token_and_trusted_host(tmp_path, results_dir):
    pkg = tmp_path / "pkg"
    pkg.mkdir()
    (pkg / "core_meta.json").write_text('{"version": "8.5.0"}', encoding="utf-8")

    pak = tmp_path / "frontend.pak"
    key = _build_pak(
        pak,
        {
            "/index.html": (b"<html><div id=\"root\"></div></html>", "text/html; charset=utf-8"),
            "/assets/c-app.js": (b"console.log(42);", "application/javascript; charset=utf-8"),
        },
    )
    settings = Settings(
        results_dir=results_dir,
        data_dir=tmp_path / "data",
        storage_dir=tmp_path,
        quantimate_dir=pkg,
        database_file=tmp_path / "h.sqlite",
        ledger_dir=tmp_path / "ledger",
    )
    token = "teszt-titkos-munkamenet-token"
    app = create_app(settings, hardened=True, session_token=token, frontend_pak=pak, pak_key=key)

    with TestClient(app, base_url="http://127.0.0.1") as client:
        # Health publikus, és core_meta.json-ból olvassa a verziót
        health = client.get("/api/v1/health")
        assert health.status_code == 200
        core = next(c for c in health.json()["components"] if c["id"] == "core")
        assert core["state"] == "live" and core["detail"] == "v8.5.0"

        # Swagger / ReDoc / OpenAPI zárva (404, nem SPA 200!)
        for blocked in ("/docs", "/redoc", "/openapi.json"):
            assert client.get(blocked).status_code == 404

        # Token nélküli API kérés 401
        assert client.get("/api/v1/tickers").status_code == 401

        # Fejléces token elfogadva
        assert client.get("/api/v1/tickers", headers={"X-QM-Token": token}).status_code == 200

        # Hibás indítási token 401
        assert client.get("/__auth?t=rossz", follow_redirects=False).status_code == 401

        # Érvényes /__auth beállítja az HttpOnly sütit, utána a süti hitelesít
        handshake = client.get(f"/__auth?t={token}", follow_redirects=False)
        assert handshake.status_code == 302
        assert "httponly" in handshake.headers["set-cookie"].lower()
        assert client.get("/api/v1/tickers").status_code == 200

        # Titkosított VFS kiszolgálja a felületet és a JS-t RAM-ból
        assert "<div id=\"root\">" in client.get("/briefing").text
        assert client.get("/assets/c-app.js").text == "console.log(42);"

        # DNS rebinding védelem: idegen Host fejléc elutasítva
        evil = client.get("/api/v1/health", headers={"host": "attacker.example.com"})
        assert evil.status_code == 400


def test_core_probe_supports_pyd_fallback_without_py(tmp_path):
    pkg = tmp_path / "quantimate"
    pkg.mkdir()
    (pkg / "__init__.cp312-win_amd64.pyd").write_bytes(b"MZ")
    result = QuantimateCoreProbe(pkg).check()
    assert result.state.value == "live"


def test_bundle_root_supports_frozen_without_meipass(monkeypatch, tmp_path):
    exe_dir = tmp_path / "QuantiMate"
    internal = exe_dir / "_internal"
    internal.mkdir(parents=True)
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.delattr(sys, "_MEIPASS", raising=False)
    monkeypatch.setattr(sys, "executable", str(exe_dir / "QuantiMate.exe"))
    assert paths.is_frozen() is True
    assert paths.bundle_root() == internal
