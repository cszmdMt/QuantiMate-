import math
from datetime import date

import pytest

from app.infrastructure.quantimate.volatility_model_adapter import (
    MODEL_ID,
    WARMUP,
    LightGbmVolatilityModel,
    qlike,
    volatility_dataset,
)
from tests.helpers import make_bars


def test_dataset_targets_are_next_day_and_last_is_unknown():
    bars = make_bars(80)
    features, targets, reference = volatility_dataset(bars)
    assert len(features) == len(targets) == len(reference) == len(bars) - WARMUP
    assert targets[-1] is None
    assert all(t is not None for t in targets[:-1])
    assert all(len(row) == 4 and all(math.isfinite(v) for v in row) for row in features)


def test_qlike_is_zero_for_a_perfect_forecast_and_positive_otherwise():
    assert qlike(0.0004, 0.0004) == pytest.approx(0.0)
    assert qlike(0.0004, 0.0001) > 0
    assert qlike(0.0001, 0.0004) > 0


def test_retraining_schedule(tmp_path):
    model = LightGbmVolatilityModel(tmp_path, retrain_days=7)
    origin = date(2026, 12, 11)
    assert model._needs_training(None, origin)
    assert model._needs_training({"model": "regi", "trained_until": "2026-12-10"}, origin)
    assert not model._needs_training({"model": MODEL_ID, "trained_until": "2026-12-08"}, origin)
    assert model._needs_training({"model": MODEL_ID, "trained_until": "2026-12-04"}, origin)
    # a jövőben betanított modell (pl. visszamenőleges futásnál) sosem használható
    assert model._needs_training({"model": MODEL_ID, "trained_until": "2026-12-12"}, origin)


def test_short_history_gives_no_forecast(tmp_path):
    assert LightGbmVolatilityModel(tmp_path).forecast("NVDA", make_bars(100)) is None
