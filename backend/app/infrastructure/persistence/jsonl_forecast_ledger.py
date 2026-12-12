"""JSONL-alapú, hash-láncolt előrejelzési napló (`IForecastLedger`).

A láncolás pontosan a `quantimate/backtest/live_ledger.py` algoritmusát követi
(kanonikus JSON → SHA-256, `prev_hash` a genesistől), így a mag saját
`verify_chain`-je is elfogadja a fájlt — de ez a modul a `quantimate`
csomagot NEM importálja, ezért a webes API is biztonságosan olvashatja.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import threading
from pathlib import Path

from app.domain.ports.repositories import IForecastLedger

GENESIS_HASH = "0" * 64


def hash_record(record: dict) -> str:
    payload = {k: v for k, v in record.items() if k != "hash"}
    blob = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()


class JsonlForecastLedger(IForecastLedger):
    def __init__(self, path: Path) -> None:
        self._path = path
        self._lock = threading.Lock()

    @property
    def path(self) -> Path:
        return self._path

    def read(self) -> list[dict]:
        if not self._path.exists():
            return []
        with self._path.open("r", encoding="utf-8") as handle:
            return [json.loads(line) for line in handle if line.strip()]

    def append(self, record: dict) -> dict:
        with self._lock:
            records = self.read()
            entry = dict(record)
            entry.setdefault("timestamp", dt.datetime.now(dt.timezone.utc).isoformat())
            entry["prev_hash"] = records[-1]["hash"] if records else GENESIS_HASH
            entry["hash"] = hash_record(entry)
            self._path.parent.mkdir(parents=True, exist_ok=True)
            with self._path.open("a", encoding="utf-8", newline="\n") as handle:
                handle.write(json.dumps(entry, ensure_ascii=False) + "\n")
                handle.flush()
                os.fsync(handle.fileno())
            return entry

    def verify(self) -> dict:
        records = self.read()
        previous = GENESIS_HASH
        for index, record in enumerate(records):
            if record.get("prev_hash") != previous:
                return {"valid": False, "n": len(records), "broken_at": index, "reason": "prev_hash lánc-törés"}
            if hash_record(record) != record.get("hash"):
                return {"valid": False, "n": len(records), "broken_at": index, "reason": "tartalom-hash eltérés (módosított sor)"}
            previous = record["hash"]
        return {"valid": True, "n": len(records), "broken_at": None, "reason": None}
