import math

from app.infrastructure.quantimate.regime_adapter import regime_features, regime_state
from tests.helpers import make_bars


def test_features_are_causal_return_and_log_variance():
    bars = make_bars(40)
    features = regime_features(bars)
    assert len(features) == len(bars) - 1
    assert features[0][0] == math.log(bars[1].close / bars[0].close)
    assert all(math.isfinite(value) for row in features for value in row)


def test_core_labels_map_to_states():
    assert regime_state("Turbulens") == "turbulent"
    assert regime_state("Emelkedő tendencia") == "trend_up"
    assert regime_state("Csökkenő tendencia") == "trend_down"
    assert regime_state("ismeretlen") == "normal"
