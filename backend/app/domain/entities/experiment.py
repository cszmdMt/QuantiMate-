"""Közzétett, ismételt kísérletek entitásai (V8 vs. V8.5 összehasonlítás)."""

from __future__ import annotations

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
class BandResult:
    """Egy sáv összes verziójának dátumpáronkénti eredménye."""

    band: Band
    outcomes: list[PairOutcome] = field(default_factory=list)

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
