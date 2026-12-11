"""Közös teszt-fixture-ök: apró, ellenőrizhető kísérleti eredménymappa."""

import json
from pathlib import Path

import pytest

HEADER = "record_type;phase;version;pair_id;forecast_date;status;target;horizon;loss;reference_loss;beats_reference;ties_reference;direction_hit;selected_arm;selected_iterations;selected_config;selected_combine;inside_90;inside_50;raw_inside_90;raw_inside_50"


def _write_band(directory: Path, rows: list[str], schema: int = 3) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    meta = {
        "protocol": {"schema": schema, "seeds": list(range(1, 4)), "date_pairs": [["a", "b"]] * 2},
        "experiment_id": f"exp-{directory.name}",
        "snapshot_id": "snap-1",
    }
    (directory / "experiment.json").write_text(json.dumps(meta), encoding="utf-8")
    (directory / "results.csv").write_text("\ufeff" + "\n".join([HEADER, *rows]) + "\n", encoding="utf-8")


@pytest.fixture()
def results_dir(tmp_path: Path) -> Path:
    root = tmp_path / "results"
    _write_band(
        root / "runA" / "parallel" / "price_h01",
        [
            "ensemble_mean;external_next_day;V8;1;2021-02-01;complete;price;1;2,0;2,0;0;1;0;;;;;;;;",
            "ensemble_mean;external_next_day;V8;2;2021-03-10;complete;price;1;4,0;3,0;0;0;1;;;;;;;;",
            "ensemble_mean;external_next_day;V8.5;1;2021-02-01;complete;price;1;1,0;2,0;1;0;1;;;;;;;;",
            "ensemble_mean;external_next_day;V8.5;2;2021-03-10;complete;price;1;3,0;3,0;0;1;1;;;;;;;;",
            # Ezeket a sorokat a repository-nak figyelmen kívül kell hagynia:
            "individual;external_next_day;V8;1;2021-02-01;success;price;1;9,0;9,0;0;0;0;naive;0;none;none;1;0;1;0",
            "individual;external_next_day;V8.5;1;2021-02-01;success;price;1;9,0;9,0;0;0;0;earnings;400;regularized;har;1;1;0;0",
            "individual;external_next_day;V8.5;2;2021-03-10;success;price;1;9,0;9,0;0;0;0;earnings;1600;regularized;none;0;0;0;0",
            "individual;external_next_day;V8.5;2;2021-03-10;success;price;1;9,0;9,0;0;0;0;naive;0;none;none;1;0;1;0",
            "individual;external_next_day;V8.5;2;2021-03-10;failed;price;1;9,0;9,0;0;0;0;earnings;800;regularized;none;1;1;1;1",
            "ensemble_mean;external_next_day;V8;3;2021-05-13;incomplete;price;1;9,0;9,0;0;0;0;;;;;;;;",
        ],
    )
    _write_band(
        root / "runA" / "parallel" / "volatility_h05",
        [
            "ensemble_mean;external_5_sessions;V8;1;2021-02-05;complete;volatility;5;-4,0;-3,9;1;0;;;;;;;;;",
            "ensemble_mean;external_5_sessions;V8.5;1;2021-02-05;complete;volatility;5;-4,2;-3,9;1;0;;;;;;;;;",
        ],
    )
    (root / "figures").mkdir()
    return root
