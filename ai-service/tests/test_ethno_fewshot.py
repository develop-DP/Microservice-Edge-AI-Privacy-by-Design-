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


def test_rag_loads_nacam_chunks(monkeypatch):
    monkeypatch.setattr(rag_svc, "_chunks", None)
    chunks = rag_svc._load_lexicon_chunks()
    nacam = [c for c in chunks if c.get("kind") == "nacam"]
    assert len(nacam) == 18
    retail = [c for c in nacam if c.get("sector") == "RETAIL"]
    assert retail
    assert any("NACAM G" in c["text"] for c in retail)
    assert any("edgeia_sector=null" in c["text"] for c in nacam)


def test_rag_loads_region_chunks(monkeypatch):
    """Classeur1 : vecteurs ethno-économiques agrégés par région (Zero-PII)."""
    monkeypatch.setattr(rag_svc, "_chunks", None)
    chunks = rag_svc._load_lexicon_chunks()
    regions = [c for c in chunks if c.get("kind") == "region"]
    assert len(regions) == 10
    assert any("Littoral" in c["text"] for c in regions)
    assert all(c["sector"] == "*" for c in regions)
