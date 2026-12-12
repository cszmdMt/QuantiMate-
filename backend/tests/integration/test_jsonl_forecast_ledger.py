import hashlib
import json

from app.infrastructure.persistence.jsonl_forecast_ledger import GENESIS_HASH, JsonlForecastLedger


def test_chain_append_and_verify(tmp_path):
    ledger = JsonlForecastLedger(tmp_path / "ledger" / "NVDA.jsonl")
    first = ledger.append({"type": "prediction", "origin_date": "2026-12-10", "value": 1.5})
    second = ledger.append({"type": "prediction", "origin_date": "2026-12-11", "value": 2.5})
    assert first["prev_hash"] == GENESIS_HASH
    assert second["prev_hash"] == first["hash"]
    assert ledger.verify() == {"valid": True, "n": 2, "broken_at": None, "reason": None}

    # A hash a kanonikus JSON SHA-256-ja a 'hash' mező nélkül (a live_ledger algoritmusa).
    payload = {k: v for k, v in first.items() if k != "hash"}
    canonical = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    assert first["hash"] == hashlib.sha256(canonical).hexdigest()


def test_tampering_is_detected(tmp_path):
    path = tmp_path / "NVDA.jsonl"
    ledger = JsonlForecastLedger(path)
    ledger.append({"type": "prediction", "value": 1})
    ledger.append({"type": "prediction", "value": 2})
    lines = path.read_text(encoding="utf-8").splitlines()
    record = json.loads(lines[0])
    record["value"] = 999
    lines[0] = json.dumps(record)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    result = ledger.verify()
    assert result["valid"] is False and result["broken_at"] == 0


def test_missing_file_is_an_empty_valid_chain(tmp_path):
    ledger = JsonlForecastLedger(tmp_path / "missing.jsonl")
    assert ledger.read() == []
    assert ledger.verify()["valid"] is True
