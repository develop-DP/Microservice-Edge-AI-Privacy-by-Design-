"""Tests du builder de dataset Zero-PII (sans GPU / sans torch)."""

from __future__ import annotations

import json
from pathlib import Path

from training.build_dataset import build_examples, write_jsonl

_LEXICON = Path(__file__).resolve().parent.parent / "data" / "cultural_lexicon.json"
_GLOSSARY = Path(__file__).resolve().parent.parent / "data" / "camfranglais_glossary.json"


def test_build_examples_zeropii_placeholders():
    lexicon = json.loads(_LEXICON.read_text(encoding="utf-8"))
    glossary = json.loads(_GLOSSARY.read_text(encoding="utf-8"))
    examples = build_examples(lexicon, seed=0, glossary=glossary, parquet_path=None)
    assert len(examples) >= 100
    for ex in examples[:50]:
        assistant = ex["messages"][-1]["content"]
        assert "[CIVILITE]" in assistant
        assert "[SOLDE_POINTS]" in assistant
        assert "[NOM_SECTEUR]" in assistant
        assert "+237" not in assistant
        system = ex["messages"][0]["content"]
        assert "Style:" in system
        assert "vulgarité" in system.lower() or "Jamais de vulgarité" in system


def test_write_jsonl_roundtrip(tmp_path):
    lexicon = json.loads(_LEXICON.read_text(encoding="utf-8"))
    examples = build_examples(lexicon, seed=1, parquet_path=None)[:30]
    out = tmp_path / "t.jsonl"
    n_train, n_val = write_jsonl(examples, out, val_ratio=0.2)
    assert n_train + n_val == 30
    assert out.is_file()
    line = out.read_text(encoding="utf-8").splitlines()[0]
    row = json.loads(line)
    assert "messages" in row


def test_glossary_style_examples_included():
    lexicon = json.loads(_LEXICON.read_text(encoding="utf-8"))
    glossary = {
        "style_examples": ["Yo bro, ça dit quoi?", "Go check ton solde afta."],
    }
    examples = build_examples(lexicon, seed=2, glossary=glossary, parquet_path=None)
    sources = {ex["meta"]["source"] for ex in examples}
    assert any(s.startswith("glossary_style") for s in sources)


def test_synth_cameroon_examples_merged():
    lexicon = json.loads(_LEXICON.read_text(encoding="utf-8"))
    synth = Path(__file__).resolve().parent.parent / "training" / "dataset" / "synthetic_cameroon_incentives.jsonl"
    examples = build_examples(
        lexicon, seed=3, parquet_path=None, synth_path=synth
    )
    synth_ex = [ex for ex in examples if ex["meta"].get("source") == "synth_cameroon"]
    assert len(synth_ex) >= 20
    for ex in synth_ex[:5]:
        assert "[CIVILITE]" in ex["messages"][-1]["content"]
        assert "[NOM_SECTEUR]" in ex["messages"][-1]["content"]
