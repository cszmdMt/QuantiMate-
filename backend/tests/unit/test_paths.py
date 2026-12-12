import sys

from app.infrastructure.config import paths


def test_development_paths_are_the_repo(monkeypatch):
    monkeypatch.delenv("QM_HOME", raising=False)
    monkeypatch.delattr(sys, "frozen", raising=False)
    assert paths.bundle_root() == paths.REPO_ROOT
    assert paths.user_home() == paths.REPO_ROOT


def test_frozen_program_keeps_user_data_in_localappdata(monkeypatch, tmp_path):
    monkeypatch.delenv("QM_HOME", raising=False)
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path / "bundle"), raising=False)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "local"))
    assert paths.bundle_root() == tmp_path / "bundle"
    assert paths.user_home() == tmp_path / "local" / "QuantiMate"


def test_qm_home_overrides_everywhere(monkeypatch, tmp_path):
    monkeypatch.setenv("QM_HOME", str(tmp_path / "sajat"))
    assert paths.user_home() == tmp_path / "sajat"
