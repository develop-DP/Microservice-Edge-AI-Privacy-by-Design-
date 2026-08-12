"""Résolution MODEL_PATH + messages d'indisponibilité GGUF."""

from pathlib import Path

import pytest

from app.services import inference as inf


def test_resolved_model_path_prefers_ai_service_root(tmp_path, monkeypatch):
    gguf = tmp_path / "tiny.gguf"
    gguf.write_bytes(b"GGUF" + b"\0" * 64)
    other = tmp_path / "cwd_elsewhere"
    other.mkdir()
    monkeypatch.setattr(inf, "_AI_SERVICE_ROOT", tmp_path)
    monkeypatch.setattr(inf.settings, "model_path", "tiny.gguf")
    monkeypatch.chdir(other)
    resolved = inf.resolved_model_path()
    assert resolved == gguf.resolve()
    assert inf.model_file_exists() is True


def test_generate_503_message_includes_load_error(monkeypatch):
    inf.reset_runtime_state_for_tests()
    monkeypatch.setattr(inf.settings, "stub_mode_force", False)
    monkeypatch.setattr(inf.settings, "allow_stub_fallback", False)
    monkeypatch.setattr(inf, "_load_error", "GGUF introuvable : test")
    monkeypatch.setattr(inf, "get_llm", lambda: None)

    with pytest.raises(RuntimeError) as exc:
        inf.generate("Langue: fr\nSMS test", max_tokens=8)
    msg = str(exc.value)
    assert "SLM GGUF requis" in msg
    assert "GGUF introuvable" in msg


def test_generation_ready_false_when_gguf_required_and_unloaded(monkeypatch):
    inf.reset_runtime_state_for_tests()
    monkeypatch.setattr(inf.settings, "stub_mode_force", False)
    monkeypatch.setattr(inf.settings, "allow_stub_fallback", False)
    assert inf.is_generation_ready() is False


def test_generation_ready_true_when_stub_allowed(monkeypatch):
    inf.reset_runtime_state_for_tests()
    monkeypatch.setattr(inf.settings, "allow_stub_fallback", True)
    assert inf.is_generation_ready() is True
