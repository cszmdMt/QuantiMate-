"""Közzétett, ismételt kísérletek entitásai (V8 vs. V8.5 összehasonlítás)."""

from __future__ import annotations

import math
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from statistics import fmean

from app.domain.value_objects.horizon import Band


@dataclass(frozen=True, slots=True)
class PairOutcome:
    """Egy dátumpár (cutoff → előrejelzés) ensemble-átlagolt eredménye."""

    pair_id: int
    forecast_date: str
    version: str
    loss: float
    reference_loss: float
    beats_reference: bool
    ties_reference: bool
    direction_hit: bool | None = None


@dataclass(frozen=True, slots=True)
class VersionSummary:
    """Egy modellverzió összesített teljesítménye egy sávban."""

    version: str
    pairs: int
    mean_loss: float
    mean_reference_loss: float
    reference_win_rate: float
    reference_tie_rate: float
    direction_hit_rate: float | None

    @property
    def improvement_vs_reference(self) -> float:
        """Relatív javulás a referenciához képest (pozitív = jobb).

        A QLIKE negatív is lehet, ezért az abszolút referenciaértékkel osztunk.
        """
        if self.mean_reference_loss == 0:
            return 0.0
        return (self.mean_reference_loss - self.mean_loss) / abs(self.mean_reference_loss)


@dataclass(slots=True)
class SelectionStats:
    """Egy verzió modellválasztásai egy sávban (minden sikeres egyedi futásból).

    `trees`: a választott LightGBM-fák száma → futások száma (0 = naiv/referencia,
    nincs fa). `arms`: a választott jellemzőcsoport → futások száma.
    """

    version: str
    runs: int = 0
    arms: Counter = field(default_factory=Counter)
    trees: Counter = field(default_factory=Counter)
    configs: Counter = field(default_factory=Counter)
    combines: Counter = field(default_factory=Counter)

    def add(self, arm: str, trees: int, config: str | None, combine: str | None) -> None:
        self.runs += 1
        self.arms[arm] += 1
        self.trees[trees] += 1
        if config:
            self.configs[config] += 1
        if combine:
            self.combines[combine] += 1

    @property
    def median_trees(self) -> int:
        """A futásonkénti fák számának mediánja (alsó medián, egész)."""
        if self.runs == 0:
            return 0
        middle = (self.runs - 1) // 2
        seen = 0
        for count in sorted(self.trees):
            seen += self.trees[count]
            if seen > middle:
                return count
        return 0

    @property
    def tree_free_share(self) -> float:
        """A fa nélküli (naiv/referencia) választások aránya."""
        return self.trees.get(0, 0) / self.runs if self.runs else 0.0


def wilson_interval(successes: float, n: int, z: float = 1.959964) -> tuple[float, float]:
    """Wilson-féle 95 %-os konfidencia-intervallum egy arányra (kis mintán is jól viselkedik)."""
    if n <= 0:
        return (0.0, 1.0)
    p = successes / n
    denominator = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denominator
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denominator
    return (max(0.0, centre - half), min(1.0, centre + half))


@dataclass(frozen=True, slots=True)
class CoverageSummary:
    """Egy névleges sáv (pl. 90 %) tényleges találati aránya dátumpárokon."""

    nominal: float
    pairs: int
    rate: float
    ci_low: float
    ci_high: float

    @property
    def honest(self) -> bool:
        """A névleges szint a konfidencia-intervallumon belül van-e."""
        return self.ci_low <= self.nominal <= self.ci_high


@dataclass(slots=True)
class CalibrationStats:
    """Sávtalálatok egy verzióra: dátumpáronként a seedek átlaga.

    A seedek ugyanarra a dátumpárra gyakran azonos sávot adnak, ezért a
    független megfigyelés a dátumpár — erre számolunk arányt és intervallumot.
    """

    version: str
    inside: dict[str, dict[int, list[float]]] = field(
        default_factory=lambda: defaultdict(lambda: defaultdict(list))
    )

    def add(self, kind: str, pair_id: int, value: float) -> None:
        self.inside[kind][pair_id].append(value)

    def summary(self, kind: str, nominal: float) -> CoverageSummary | None:
        per_pair = [fmean(values) for values in self.inside.get(kind, {}).values() if values]
        if not per_pair:
            return None
        hits = sum(per_pair)
        low, high = wilson_interval(hits, len(per_pair))
        return CoverageSummary(nominal, len(per_pair), hits / len(per_pair), low, high)


@dataclass(slots=True)
class BandResult:
    """Egy sáv összes verziójának dátumpáronkénti eredménye."""

    band: Band
    outcomes: list[PairOutcome] = field(default_factory=list)
    selections: dict[str, SelectionStats] = field(default_factory=dict)
    calibrations: dict[str, CalibrationStats] = field(default_factory=dict)

    def calibration_for(self, version: str) -> CalibrationStats:
        if version not in self.calibrations:
            self.calibrations[version] = CalibrationStats(version)
        return self.calibrations[version]

    def selection_for(self, version: str) -> SelectionStats:
        if version not in self.selections:
            self.selections[version] = SelectionStats(version)
        return self.selections[version]

    @property
    def versions(self) -> list[str]:
        return sorted({outcome.version for outcome in self.outcomes})

    def outcomes_for(self, version: str) -> list[PairOutcome]:
        return sorted(
            (o for o in self.outcomes if o.version == version), key=lambda o: o.pair_id
        )

    def summarize(self, version: str) -> VersionSummary:
        rows = self.outcomes_for(version)
        if not rows:
            return VersionSummary(version, 0, float("nan"), float("nan"), 0.0, 0.0, None)
        hits = [o.direction_hit for o in rows if o.direction_hit is not None]
        return VersionSummary(
            version=version,
            pairs=len(rows),
            mean_loss=fmean(o.loss for o in rows),
            mean_reference_loss=fmean(o.reference_loss for o in rows),
            reference_win_rate=sum(o.beats_reference for o in rows) / len(rows),
            reference_tie_rate=sum(o.ties_reference for o in rows) / len(rows),
            direction_hit_rate=(sum(hits) / len(hits)) if hits else None,
        )

    def lower_loss_version(self) -> str | None:
        """Az átlagosan kisebb veszteségű verzió (döntetlennél None).

        Ez leíró összevetés, nem szignifikanciateszt.
        """
        summaries = [self.summarize(v) for v in self.versions]
        if len(summaries) < 2:
            return None
        best = min(summaries, key=lambda s: s.mean_loss)
        if sum(1 for s in summaries if s.mean_loss == best.mean_loss) > 1:
            return None
        return best.version


@dataclass(slots=True)
class ExperimentRun:
    """Egy közzétett kísérleti futás (pl. `results/test2`)."""

    run_id: str
    title: str
    schema: int
    experiment_ids: tuple[str, ...]
    snapshot_ids: tuple[str, ...]
    seeds: int
    date_pairs: int
    bands: list[BandResult] = field(default_factory=list)

    @property
    def versions(self) -> list[str]:
        return sorted({v for band in self.bands for v in band.versions})

    def band(self, key: str) -> BandResult | None:
        return next((b for b in self.bands if b.band.key == key), None)
