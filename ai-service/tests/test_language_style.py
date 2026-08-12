"""Tests glossaire + chunks RAG style / vulgarité + ton dynamique."""

from __future__ import annotations

from app.services.language_style import (
    contains_vulgarity,
    dynamic_style_guideline,
    glossary_rag_chunks,
    guideline_for,
    is_corpus_snippet_safe,
)
from app.services.rag import _load_lexicon_chunks


def test_glossary_chunks_loaded():
    chunks = glossary_rag_chunks()
    assert len(chunks) >= 10
    assert any(c["kind"] == "glossary" for c in chunks)
    assert all(not contains_vulgarity(c["text"]) for c in chunks)


def test_rag_includes_style_and_glossary():
    # Force reload
    import app.services.rag as rag_mod

    rag_mod._chunks = None
    chunks = _load_lexicon_chunks()
    kinds = {c.get("kind") for c in chunks}
    assert "style" in kinds or "glossary" in kinds
    assert any(c.get("language") == "camfranglais" for c in chunks)


def test_snippet_safety():
    assert is_corpus_snippet_safe("Yo bro, ça dit quoi?")
    assert not is_corpus_snippet_safe("short")
    assert not is_corpus_snippet_safe("Go niass tonight with everyone here now")
    assert not is_corpus_snippet_safe("Call +237699123456 right now please")


def test_dynamic_style_jeune_urbain():
    g = dynamic_style_guideline("camfranglais", age_bucket="AGE_18_25", persona="JEUNE_URBAIN")
    assert "dynamique" in g.lower() or "complice" in g.lower()
    assert "Camfranglais" in g or guideline_for("camfranglais") in g


def test_dynamic_style_mere_famille():
    g = dynamic_style_guideline("fr", age_bucket="AGE_26_35", persona="MERE_FAMILLE")
    assert "chaleureux" in g.lower() or "foyer" in g.lower() or "tontine" in g.lower()


def test_dynamic_style_salarie_institutional():
    g = dynamic_style_guideline("fr", age_bucket="AGE_50_PLUS", persona="SALARIE")
    assert "respectueux" in g.lower() or "institutionnel" in g.lower()


def test_dynamic_style_payday_tontine_balanced():
    g = dynamic_style_guideline("fr", event_type="PAYDAY_TONTINE", persona="MERE_FAMILLE")
    assert "cotisation" in g.lower() or "tontine" in g.lower() or "paie" in g.lower()


def test_dynamic_style_dormant_reengagement():
    g = dynamic_style_guideline("fr", lifecycle="DORMANT")
    assert "réengagement" in g.lower() or "manqué" in g.lower() or "manque" in g.lower()


def test_dynamic_style_cashback_verb():
    g = dynamic_style_guideline("fr", reward="CASHBACK")
    assert "cashback" in g.lower()
