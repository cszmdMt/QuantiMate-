import math

import pytest

from app.domain.entities.experiment import BandResult, PairOutcome
from app.domain.exceptions import ValidationError
from app.domain.value_objects.horizon import Band, Horizon, Target


def _outcome(pair: int, version: str, loss: float, reference: float) -> PairOutcome:
    return PairOutcome(pair, f"2021-0{pair}-01", version, loss, reference, loss < reference, loss == reference)


def test_horizon_rejects_unsupported_value():
    with pytest.raises(ValidationError):
        Horizon(3)


def test_band_key_and_loss_metric():
    band = Band(Target.VOLATILITY, Horizon(21))
    assert band.key == "volatility_h21"
    assert band.target.loss_metric == "QLIKE"
    assert Target.PRICE.loss_metric == "MAPE %"


def test_summary_aggregates_per_version():
    result = BandResult(
        Band(Target.PRICE, Horizon(1)),
        [_outcome(1, "V8", 2.0, 2.0), _outcome(2, "V8", 4.0, 3.0), _outcome(1, "V8.5", 1.0, 2.0)],
    )
    summary = result.summarize("V8")
    assert summary.pairs == 2
    assert math.isclose(summary.mean_loss, 3.0)
    assert math.isclose(summary.mean_reference_loss, 2.5)
    assert summary.reference_win_rate == 0.0
    assert summary.reference_tie_rate == 0.5
    assert math.isclose(summary.improvement_vs_reference, -0.2)


def test_lower_loss_version_handles_ties_and_negative_losses():
    tied = BandResult(Band(Target.PRICE, Horizon(5)), [_outcome(1, "V8", 5.0, 5.0), _outcome(1, "V8.5", 5.0, 5.0)])
    assert tied.lower_loss_version() is None

    qlike = BandResult(
        Band(Target.VOLATILITY, Horizon(5)),
        [_outcome(1, "V8", -4.0, -3.9), _outcome(1, "V8.5", -4.2, -3.9)],
    )
    assert qlike.lower_loss_version() == "V8.5"
    # Negatív referenciánál is a javulás előjele helyes (kisebb QLIKE = jobb).
    assert qlike.summarize("V8.5").improvement_vs_reference > 0


def test_wilson_interval_and_pair_level_coverage():
    from app.domain.entities.experiment import CalibrationStats, wilson_interval

    low, high = wilson_interval(27, 30)
    assert 0.73 < low < 0.75 and 0.96 < high < 0.97
    stats = CalibrationStats("V8")
    for seed_value in (1, 1, 1):  # azonos dátumpár több seeddel = egy megfigyelés
        stats.add("inside_90", 1, seed_value)
    stats.add("inside_90", 2, 0)
    summary = stats.summary("inside_90", 0.9)
    assert summary.pairs == 2
    assert summary.rate == pytest.approx(0.5)
    assert stats.summary("missing", 0.9) is None
