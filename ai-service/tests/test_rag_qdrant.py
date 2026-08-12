"""Qdrant optionnel — skip propre en stub/nodocker."""

from __future__ import annotations

from unittest.mock import patch

from app.config import settings
from app.services import rag as rag_svc


def test_qdrant_wanted_false_when_stub_force(monkeypatch):
    monkeypatch.setattr(settings, "stub_mode_force", True)
    monkeypatch.setattr(settings, "qdrant_enabled", True)
    assert rag_svc.qdrant_wanted() is False


def test_qdrant_wanted_true_when_enabled_non_stub(monkeypatch):
    monkeypatch.setattr(settings, "stub_mode_force", False)
    monkeypatch.setattr(settings, "qdrant_enabled", True)
    assert rag_svc.qdrant_wanted() is True


def test_ensure_qdrant_index_skips_without_connect_in_stub(monkeypatch):
    monkeypatch.setattr(settings, "stub_mode_force", True)
    monkeypatch.setattr(settings, "qdrant_enabled", True)
    with patch("app.services.rag._qdrant_client") as mock_client:
        assert rag_svc.ensure_qdrant_index() == 0
        mock_client.assert_not_called()
    assert rag_svc.backend_name() == "lexicon-local"


def test_ensure_qdrant_index_skips_when_disabled(monkeypatch):
    monkeypatch.setattr(settings, "stub_mode_force", False)
    monkeypatch.setattr(settings, "qdrant_enabled", False)
    with patch("app.services.rag._qdrant_client") as mock_client:
        assert rag_svc.ensure_qdrant_index() == 0
        mock_client.assert_not_called()


def test_embed_text_dim_and_norm():
    v = rag_svc.embed_text("ramadan retail cameroun fidelite")
    assert len(v) == rag_svc.embedding_dim() == 384
    assert rag_svc.embedding_backend() == "hash-ngram-384"
    norm = sum(x * x for x in v) ** 0.5
    assert abs(norm - 1.0) < 1e-5


def test_embed_text_separates_topics():
    a = rag_svc.embed_text("sector:RETAIL language:fr ramadan iftar points")
    b = rag_svc.embed_text("sector:HEALTH language:fr checkup bien-etre")
    # cosine should not be ~1 between unrelated topics
    dot = sum(x * y for x, y in zip(a, b))
    assert dot < 0.95
