import pytest

from app.domain.exceptions import DataUnavailableError, NotFoundError
from app.infrastructure.config.settings import REPO_ROOT
from app.infrastructure.persistence.file_experiment_repo import FileExperimentRepository


def test_reads_only_complete_ensemble_rows(results_dir):
    run = FileExperimentRepository(results_dir).get_run("runA")
    assert run.schema == 3
    assert run.seeds == 3
    assert [b.band.key for b in run.bands] == ["price_h01", "volatility_h05"]
    price = run.band("price_h01")
    assert len(price.outcomes) == 4  # individual és incomplete sorok kimaradnak
    assert price.summarize("V8").mean_loss == pytest.approx(3.0)
    assert price.summarize("V8.5").direction_hit_rate == pytest.approx(1.0)
    assert run.band("volatility_h05").outcomes[0].direction_hit is None


def test_ignores_directories_without_results(results_dir):
    runs = FileExperimentRepository(results_dir).list_runs()
    assert [r.run_id for r in runs] == ["runA"]


def test_unknown_run_and_missing_directory(results_dir, tmp_path):
    with pytest.raises(NotFoundError):
        FileExperimentRepository(results_dir).get_run("nope")
    with pytest.raises(DataUnavailableError):
        FileExperimentRepository(tmp_path / "missing").list_runs()


@pytest.mark.skipif(not (REPO_ROOT / "results" / "test2").is_dir(), reason="a közzétett eredmények nincsenek jelen")
def test_published_results_are_readable():
    runs = {run.run_id: run for run in FileExperimentRepository(REPO_ROOT / "results").list_runs()}
    assert {"test1", "test2"} <= runs.keys()
    assert len(runs["test2"].bands) == 6
    for band in runs["test2"].bands:
        for version in ("V8", "V8.5"):
            assert band.summarize(version).pairs == runs["test2"].date_pairs


def test_aggregates_model_selection_from_successful_individual_runs(results_dir):
    price = FileExperimentRepository(results_dir).get_run("runA").band("price_h01")
    v85 = price.selections["V8.5"]
    assert v85.runs == 3  # a sikertelen futás kimarad
    assert v85.arms == {"earnings": 2, "naive": 1}
    assert v85.trees == {400: 1, 1600: 1, 0: 1}
    assert v85.median_trees == 400
    assert v85.tree_free_share == pytest.approx(1 / 3)
    assert v85.combines["har"] == 1
    assert price.selections["V8"].median_trees == 0
