"""Fájlrendszer-alapú `IExperimentRepository`: a `results/` alatti közzétett futások.

Felismert elrendezések:
  * `results/<futás>/experiment.json` + `results.csv`          (séma 1, egy sáv)
  * `results/<futás>/parallel/<sáv>/experiment.json` + `.csv`  (séma 3, sávonként)

A CSV pontosvesszővel tagolt, tizedesvesszős (magyar Excel-formátum), UTF-8 BOM-mal.
Csak a teljes (`status == complete`) `ensemble_mean` sorokat olvassuk: ezek a
dátumpáronként 50 seed átlagából számolt, közzétett eredmények.
"""

from __future__ import annotations

import csv
import json
import threading
from dataclasses import dataclass
from pathlib import Path

from app.domain.entities.experiment import BandResult, ExperimentRun, PairOutcome
from app.domain.exceptions import DataUnavailableError, NotFoundError
from app.domain.ports.repositories import IExperimentRepository
from app.domain.value_objects.horizon import Band, Horizon, Target

ENSEMBLE_ROW = "ensemble_mean"
INDIVIDUAL_ROW = "individual"
COVERAGE_COLUMNS = ("inside_90", "inside_50", "raw_inside_90", "raw_inside_50")


def _number(value: str | None) -> float | None:
    if value is None or value.strip() == "":
        return None
    return float(value.replace(",", "."))


def _flag(value: str | None) -> bool | None:
    number = _number(value)
    return None if number is None else number >= 0.5


@dataclass(frozen=True, slots=True)
class _Source:
    experiment_json: Path
    results_csv: Path


class FileExperimentRepository(IExperimentRepository):
    def __init__(self, results_dir: Path) -> None:
        self._results_dir = results_dir
        self._cache: dict[str, ExperimentRun] | None = None
        self._lock = threading.Lock()

    # -- IExperimentRepository ------------------------------------------------

    def list_runs(self) -> list[ExperimentRun]:
        return list(self._load().values())

    def get_run(self, run_id: str) -> ExperimentRun:
        run = self._load().get(run_id)
        if run is None:
            raise NotFoundError(f"Nincs ilyen kísérleti futás: {run_id!r}")
        return run

    # -- Betöltés -------------------------------------------------------------

    def _load(self) -> dict[str, ExperimentRun]:
        if self._cache is not None:
            return self._cache
        with self._lock:
            if self._cache is None:
                self._cache = self._scan()
        return self._cache

    def _scan(self) -> dict[str, ExperimentRun]:
        if not self._results_dir.is_dir():
            raise DataUnavailableError(f"Az eredménymappa nem található: {self._results_dir.name}")
        runs: dict[str, ExperimentRun] = {}
        for run_dir in sorted(p for p in self._results_dir.iterdir() if p.is_dir()):
            sources = self._discover_sources(run_dir)
            if sources:
                runs[run_dir.name] = self._read_run(run_dir.name, sources)
        return runs

    @staticmethod
    def _discover_sources(run_dir: Path) -> list[_Source]:
        direct = _Source(run_dir / "experiment.json", run_dir / "results.csv")
        if direct.experiment_json.is_file() and direct.results_csv.is_file():
            return [direct]
        parallel = run_dir / "parallel"
        if not parallel.is_dir():
            return []
        sources = []
        for band_dir in sorted(p for p in parallel.iterdir() if p.is_dir()):
            source = _Source(band_dir / "experiment.json", band_dir / "results.csv")
            if source.experiment_json.is_file() and source.results_csv.is_file():
                sources.append(source)
        return sources

    def _read_run(self, run_id: str, sources: list[_Source]) -> ExperimentRun:
        bands: dict[str, BandResult] = {}
        experiment_ids: list[str] = []
        snapshot_ids: list[str] = []
        schema = 0
        seeds = 0
        date_pairs = 0

        for source in sources:
            try:
                meta = json.loads(source.experiment_json.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as error:
                raise DataUnavailableError(f"Sérült experiment.json: {run_id}") from error
            protocol = meta.get("protocol", {})
            schema = max(schema, int(protocol.get("schema", 0)))
            seeds = max(seeds, len(protocol.get("seeds", [])))
            date_pairs = max(date_pairs, len(protocol.get("date_pairs", [])))
            for collection, value in ((experiment_ids, meta.get("experiment_id")), (snapshot_ids, meta.get("snapshot_id"))):
                if value and value not in collection:
                    collection.append(value)
            default_horizon = int(protocol.get("horizon", 1))
            for kind, band, payload in self._read_rows(source.results_csv, default_horizon):
                result = bands.setdefault(band.key, BandResult(band=band))
                if kind == ENSEMBLE_ROW:
                    result.outcomes.append(payload)
                else:
                    version, arm, trees, config, combine, pair_id, coverage = payload
                    result.selection_for(version).add(arm, trees, config, combine)
                    calibration = result.calibration_for(version)
                    for column, value in coverage.items():
                        calibration.add(column, pair_id, value)

        ordered = sorted(bands.values(), key=lambda b: (b.band.target.value, b.band.horizon.sessions))
        return ExperimentRun(
            run_id=run_id,
            title=f"{run_id.upper()} · {len(ordered)} band{'s' if len(ordered) != 1 else ''}",
            schema=schema,
            experiment_ids=tuple(experiment_ids),
            snapshot_ids=tuple(snapshot_ids),
            seeds=seeds,
            date_pairs=date_pairs,
            bands=ordered,
        )

    @staticmethod
    def _read_rows(path: Path, default_horizon: int):
        """(`ensemble_mean`, sáv, PairOutcome) és (`individual`, sáv, választás) sorok."""
        try:
            handle = path.open(encoding="utf-8-sig", newline="")
        except OSError as error:
            raise DataUnavailableError(f"Nem olvasható: {path.name}") from error
        with handle:
            for row in csv.DictReader(handle, delimiter=";"):
                record_type = row.get("record_type")
                target = Target(row.get("target") or "price")
                horizon = Horizon(int(row.get("horizon") or default_horizon))
                if record_type == INDIVIDUAL_ROW and row.get("status") == "success":
                    arm = row.get("selected_arm") or ""
                    if not arm:
                        continue
                    trees = int(_number(row.get("selected_iterations")) or 0)
                    coverage = {
                        column: value
                        for column in COVERAGE_COLUMNS
                        if (value := _number(row.get(column))) is not None
                    }
                    yield INDIVIDUAL_ROW, Band(target, horizon), (
                        row["version"],
                        arm,
                        trees,
                        row.get("selected_config") or None,
                        row.get("selected_combine") or None,
                        int(row["pair_id"]),
                        coverage,
                    )
                    continue
                if record_type != ENSEMBLE_ROW or row.get("status") != "complete":
                    continue
                # A séma 1 még a baseline_* oszlopneveket használta.
                loss = _number(row.get("loss")) if row.get("loss") else _number(row.get("ape_pct"))
                reference = (
                    _number(row.get("reference_loss"))
                    if row.get("reference_loss")
                    else _number(row.get("baseline_ape_pct"))
                )
                beats = _flag(row.get("beats_reference") or row.get("beats_baseline"))
                ties = _flag(row.get("ties_reference") or row.get("ties_baseline"))
                if loss is None or reference is None:
                    continue
                yield ENSEMBLE_ROW, Band(target, horizon), PairOutcome(
                    pair_id=int(row["pair_id"]),
                    forecast_date=row.get("forecast_date") or "",
                    version=row["version"],
                    loss=loss,
                    reference_loss=reference,
                    beats_reference=bool(beats),
                    ties_reference=bool(ties),
                    direction_hit=_flag(row.get("direction_hit")) if target is Target.PRICE else None,
                )
