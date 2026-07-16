"""Tests glossaire + chunks RAG style / vulgarité."""

from __future__ import annotations

from app.services.language_style import (
    contains_vulgarity,
    glossary_rag_chunks,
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
