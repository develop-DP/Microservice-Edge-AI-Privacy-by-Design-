"""Tests few-shot + chargement ethno/stats RAG."""

from __future__ import annotations

from app.services import fewshot, rag as rag_svc


def test_fewshot_select_prefers_sector_and_lang():
    shots = fewshot.select("RETAIL", "camfranglais", "PAYDAY", max_shots=5)
    assert shots
    assert any("[CIVILITE]" in s and "[SOLDE_POINTS]" in s for s in shots)


def test_fewshot_format_block_nonempty():
    block = fewshot.format_block("HEALTH", "fr", "TONTINE")
    assert "few-shot" in block
    assert "[NOM_SECTEUR]" in block


def test_rag_loads_stats_and_ethno_chunks(monkeypatch):
    # Force reload
    monkeypatch.setattr(rag_svc, "_chunks", None)
    chunks = rag_svc._load_lexicon_chunks()
    kinds = {c.get("kind") for c in chunks}
    assert "stats" in kinds
    assert "ethno" in kinds
    assert any("37,7" in c["text"] or "ECAM" in c["text"] for c in chunks if c["kind"] == "stats")
    assert any("TONTINE" in c["text"] for c in chunks if c["kind"] == "ethno")
