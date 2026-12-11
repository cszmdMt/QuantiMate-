import pytest

from app.application.use_cases.compare_experiments import CompareExperiments
from app.application.use_cases.list_experiments import ListExperiments
from app.domain.entities.experiment import BandResult, ExperimentRun, PairOutcome
from app.domain.exceptions import NotFoundError
from app.domain.ports.repositories import IExperimentRepository
from app.domain.value_objects.horizon import Band, Horizon, Target


class FakeRepository(IExperimentRepository):
    def __init__(self, runs: list[ExperimentRun]) -> None:
        self._runs = {run.run_id: run for run in runs}

    def list_runs(self):
        return list(self._runs.values())

    def get_run(self, run_id):
        if run_id not in self._runs:
            raise NotFoundError(run_id)
        return self._runs[run_id]


def _run() -> ExperimentRun:
    band = BandResult(
        Band(Target.PRICE, Horizon(1)),
        [
            PairOutcome(1, "2021-02-01", "V8", 2.0, 2.0, False, True, False),
            PairOutcome(2, "2021-03-10", "V8", 4.0, 3.0, False, False, True),
            PairOutcome(1, "2021-02-01", "V8.5", 1.0, 2.0, True, False, True),
            PairOutcome(2, "2021-03-10", "V8.5", 3.0, 3.0, False, True, True),
        ],
    )
    return ExperimentRun("runA", "RUNA", 3, ("e1",), ("s1",), 50, 2, [band])


def test_compare_builds_per_band_metrics_and_pair_series():
    result = CompareExperiments(FakeRepository([_run()])).execute("runA")
    band = result.bands[0]
    assert band.key == "price_h01"
    assert [v.version for v in band.versions] == ["V8", "V8.5"]
    assert band.lower_loss_version == "V8.5"
    assert band.loss_delta == pytest.approx(-1.0)
    assert [p.pair_id for p in band.pairs] == [1, 2]
    assert band.pairs[0].losses == {"V8": 2.0, "V8.5": 1.0}
    assert band.versions[0].direction_hit_rate == pytest.approx(0.5)


def test_compare_unknown_run_raises_not_found():
    with pytest.raises(NotFoundError):
        CompareExperiments(FakeRepository([])).execute("missing")


def test_list_experiments_returns_summaries():
    summaries = ListExperiments(FakeRepository([_run()])).execute()
    assert summaries[0].run_id == "runA"
    assert summaries[0].versions == ["V8", "V8.5"]
    assert summaries[0].bands[0].key == "price_h01"
