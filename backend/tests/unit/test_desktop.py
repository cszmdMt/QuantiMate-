import socket

from app import desktop


def test_env_value_is_added_or_replaced_without_touching_other_lines(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# megjegyzés\nGEMINI_API_KEY=abc\n", encoding="utf-8")
    desktop.write_env_value(env, "SEC_CONTACT_EMAIL", "valaki@example.org")
    desktop.write_env_value(env, "SEC_CONTACT_EMAIL", "masik@example.org")
    assert desktop.read_env(env) == {"GEMINI_API_KEY": "abc", "SEC_CONTACT_EMAIL": "masik@example.org"}
    assert env.read_text(encoding="utf-8").startswith("# megjegyzés\n")


def test_email_check_and_yes_no_defaults():
    assert desktop.looks_like_email("valaki@example.org")
    assert not desktop.looks_like_email("nem email")
    assert desktop.ask_yes_no("?", True, reader=lambda _: "") is True
    assert desktop.ask_yes_no("?", True, reader=lambda _: "n") is False
    assert desktop.ask_yes_no("?", False, reader=lambda _: "igen") is True


def test_free_port_skips_a_busy_one():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as busy:
        busy.bind(("127.0.0.1", 0))
        taken = busy.getsockname()[1]
        assert desktop.find_free_port(taken, attempts=5) != taken


def test_setup_marker_round_trip(tmp_path):
    assert not desktop.setup_done(tmp_path)
    desktop.mark_setup_done(tmp_path, {"schedule": True})
    assert desktop.setup_done(tmp_path)


def test_first_run_setup_saves_email_and_skips_optional_steps(monkeypatch, tmp_path):
    monkeypatch.setenv("QM_HOME", str(tmp_path))
    import importlib

    from app.infrastructure.config import paths

    importlib.reload(paths)
    answers = iter(["valaki@example.org", "n", "n"])
    try:
        desktop.first_run_setup(reader=lambda _: next(answers))
        assert desktop.read_env(tmp_path / ".env") == {"SEC_CONTACT_EMAIL": "valaki@example.org"}
        assert desktop.setup_done(tmp_path)
    finally:
        monkeypatch.delenv("QM_HOME")
        importlib.reload(paths)
