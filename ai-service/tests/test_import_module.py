"""Tests du module d'import — fixtures xlsx/zip générées à la volée (tmp).

Ne dépend d'AUCUN binaire fourni : on fabrique de mini .xlsx (openpyxl) et .zip
(zipfile) dans un tmp dir, puis on valide la détection de schéma, le scrub
Zero-PII → buckets, la conversion des cas guardrails et la forme des sorties.
"""

from __future__ import annotations

import json
import zipfile
from pathlib import Path

import pytest

openpyxl = pytest.importorskip("openpyxl")

from training.import_module import (  # noqa: E402
    catalogue,
    clients,
    guardrail_cases,
    language_ingest,
    pii,
    rag_ingest,
)
from training.import_module import pipeline  # noqa: E402
from training.import_module.config import ImportPaths  # noqa: E402
from training.import_module.detect import discover_sources, match_column, normalize  # noqa: E402


# ── Helpers de fabrication de fixtures ──────────────────────────────────────
def make_xlsx(path: Path, sheet_name: str, headers: list[str], rows: list[list]) -> Path:
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name
    ws.append(headers)
    for row in rows:
        ws.append(row)
    wb.save(path)
    return path


def make_zip(path: Path, members: dict[str, str]) -> Path:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, content in members.items():
            zf.writestr(name, content)
    return path


# ── detect ──────────────────────────────────────────────────────────────────
def test_normalize_strips_accents_and_symbols():
    assert normalize("Tranche d'Âge") == "tranche_d_age"
    assert normalize("  SECTEUR/Activité ") == "secteur_activite"


def test_match_column_fuzzy():
    headers = ["Sexe", "Âge (tranche)", "Secteur d'activité", "Message SMS"]
    assert match_column(headers, "sex") == "Sexe"
    assert match_column(headers, "age") == "Âge (tranche)"
    assert match_column(headers, "sector") == "Secteur d'activité"
    assert match_column(headers, "text") == "Message SMS"
    assert match_column(headers, "email") is None


# ── pii / buckets ────────────────────────────────────────────────────────────
def test_map_sex_buckets():
    assert pii.map_sex("Femme") == "F"
    assert pii.map_sex("M") == "H"
    assert pii.map_sex("homme") == "H"
    assert pii.map_sex("") == "NA"
    assert pii.map_sex("autre") == "NA"


def test_map_age_buckets():
    assert pii.map_age(19) == "AGE_18_25"
    assert pii.map_age(30) == "AGE_26_35"
    assert pii.map_age(45) == "AGE_36_50"
    assert pii.map_age(72) == "AGE_50_PLUS"
    assert pii.map_age("26-35") == "AGE_26_35"
    assert pii.map_age("50+") == "AGE_50_PLUS"
    assert pii.map_age("AGE_18_25") == "AGE_18_25"
    assert pii.map_age(None) == "NA"
    assert pii.map_age(12) == "NA"  # <18 hors buckets définis


def test_map_sector():
    assert pii.map_sector("banque") == "BANKING"
    assert pii.map_sector("Santé") == "HEALTH"
    assert pii.map_sector("RETAIL") == "RETAIL"
    assert pii.map_sector("truc inconnu") is None
    assert pii.map_sector(None) is None


def test_map_nacam_section():
    assert pii.map_nacam_section("G") == "RETAIL"
    assert pii.map_nacam_section("section H") == "TRANSPORT"
    assert pii.map_nacam_section("NACAM:I") == "HOSPITALITY"
    assert pii.map_nacam_section("J") == "TELCO"
    assert pii.map_nacam_section("K") == "BANKING"
    assert pii.map_nacam_section("P") == "EDUCATION"
    assert pii.map_nacam_section("Q") == "HEALTH"
    assert pii.map_nacam_section("A") is None
    assert pii.map_nacam_section("M&N") is None
    assert pii.map_nacam_section("R&S&T") is None
    assert pii.map_nacam_section(None) is None
    assert pii.map_sector("A") is None
    assert pii.map_sector("G") == "RETAIL"


def test_pii_detection_and_redaction():
    assert pii.contains_pii("Appelez +237699123456")
    assert pii.contains_pii("Jean Dupont")
    assert pii.contains_pii("a@b.cd")
    red = pii.redact_contact_pii("Tel +237699123456 ou a@b.cd")
    assert "+237699123456" not in red
    assert "a@b.cd" not in red
    assert "[REDACTED]" in red
    # bigramme nom NON rédigé par redact_contact_pii (préserve noms propres)
    assert pii.redact_contact_pii("Le Cameroun") == "Le Cameroun"
    assert pii.has_name_bigram("Le Cameroun")


# ── clients ──────────────────────────────────────────────────────────────────
def test_clients_import_zeropii(tmp_path):
    xlsx = tmp_path / "clients_synthetiques.xlsx"
    make_xlsx(
        xlsx,
        "clients",
        ["id", "Sexe", "Age", "Secteur", "Points", "Nom", "Telephone"],
        [
            ["not-a-uuid", "Femme", 30, "banque", 250, "Jean Dupont", "+237699123456"],
            ["11111111-1111-1111-1111-111111111111", "H", 55, "retail", 40, "Paul Biya", "699887766"],
        ],
    )
    out = tmp_path / "out"
    summary = clients.import_clients(xlsx, out)

    assert summary["status"] == "ok"
    assert summary["records_written"] == 2
    assert summary["pii_cells_scrubbed"] >= 2  # noms + téléphones détectés

    lines = (out / "clients" / "clients_zeropii.jsonl").read_text(
        encoding="utf-8"
    ).splitlines()
    recs = [json.loads(x) for x in lines]

    r0, r1 = recs
    assert r0["sex"] == "F" and r0["age_bucket"] == "AGE_26_35"
    assert r0["sector"] == "BANKING" and r0["balance_tier"] == "MEDIUM"
    assert r1["sex"] == "H" and r1["age_bucket"] == "AGE_50_PLUS"
    assert r1["sector"] == "RETAIL"
    # UUID valide conservé, sinon régénéré (jamais l'id brut non-uuid)
    assert r0["customer_uuid"] != "not-a-uuid"
    assert r1["customer_uuid"] == "11111111-1111-1111-1111-111111111111"
    # Zero-PII : aucun champ nominal exporté
    for rec in recs:
        assert "name" not in rec and "phone" not in rec and "email" not in rec
        assert "Dupont" not in json.dumps(rec)


# ── guardrails ───────────────────────────────────────────────────────────────
def test_guardrail_cases_import(tmp_path):
    xlsx = tmp_path / "jeux_test_guardrails.xlsx"
    make_xlsx(
        xlsx,
        "cases",
        ["Message", "Verdict attendu", "Raison"],
        [
            ["Bonjour [CIVILITE], vos [SOLDE_POINTS] points chez [NOM_SECTEUR]!", "pass", "ok"],
            ["Appelez +237699123456 [CIVILITE] [SOLDE_POINTS] [NOM_SECTEUR]", "blocked", "pii"],
            ["[CIVILITE] go niass [SOLDE_POINTS] [NOM_SECTEUR]", "blocked", "vulgaire"],
        ],
    )
    out = tmp_path / "out"
    summary = guardrail_cases.import_guardrails(xlsx, out)

    assert summary["status"] == "ok"
    assert summary["total"] == 3
    assert summary["mismatched"] == 0
    assert summary["matched"] == 3

    fixture = json.loads(
        (out / "guardrails" / "guardrail_cases.json").read_text(encoding="utf-8")
    )
    verdicts = {c["input"][:10]: c["actual_blocked"] for c in fixture["cases"]}
    # le template valide n'est pas bloqué, les deux autres le sont
    assert list(verdicts.values()).count(True) == 2


def test_parse_expected_tokens():
    assert guardrail_cases.parse_expected("BLOCKED") is True
    assert guardrail_cases.parse_expected("ok") is False
    assert guardrail_cases.parse_expected("???") is None


# ── catalogue ────────────────────────────────────────────────────────────────
def test_catalogue_registry(tmp_path):
    xlsx = tmp_path / "catalogue_datasets_reels.xlsx"
    make_xlsx(
        xlsx,
        "catalogue",
        ["Nom dataset", "Description", "Source", "Licence", "Langue", "Secteur", "Lignes"],
        [
            ["SMS FR", "Corpus SMS français", "https://ex.org", "CC-BY", "fr", "retail", 1200],
            ["Camfr", "Phrases camfranglais", "https://ex.org/2", "MIT", "camfranglais", "telco", 800],
        ],
    )
    out = tmp_path / "out"
    summary = catalogue.import_catalogue(xlsx, out)
    assert summary["status"] == "ok"
    assert summary["count"] == 2

    registry = json.loads(
        (out / "catalogue" / "datasets_registry.json").read_text(encoding="utf-8")
    )
    ds0 = registry["datasets"][0]
    assert ds0["dataset_name"] == "SMS FR"
    assert ds0["license"] == "CC-BY"
    assert ds0["sector_mapped"] == "RETAIL"


# ── rag ──────────────────────────────────────────────────────────────────────
def test_rag_ingest_chunks_and_redaction(tmp_path):
    zip_path = tmp_path / "base_connaissances_RAG.zip"
    make_zip(
        zip_path,
        {
            "kb/retail_fr.txt": (
                "Le programme de fidelite recompense vos achats en magasin.\n\n"
                "Contactez le service au +237699887766 pour vos points."
            ),
            "kb/notes.md": "Les points expirent apres douze mois sans activite.",
        },
    )
    out = tmp_path / "out"
    summary = rag_ingest.import_rag(zip_path, out)
    assert summary["status"] == "ok"
    assert summary["chunks_written"] >= 2
    assert summary["redacted_contact_pii"] >= 1

    chunks = json.loads(
        (out / "rag" / "imported_rag_chunks.json").read_text(encoding="utf-8")
    )
    assert all({"text", "sector", "kind", "language"} <= set(c) for c in chunks)
    assert any("[REDACTED]" in c["text"] for c in chunks)
    assert any(c["sector"] == "RETAIL" for c in chunks)
    assert all("+237699887766" not in c["text"] for c in chunks)


# ── language ─────────────────────────────────────────────────────────────────
def test_language_ingest_training_jsonl(tmp_path):
    zip_path = tmp_path / "real_language_datasets_pipeline.zip"
    make_zip(
        zip_path,
        {
            "camfranglais/lines.txt": (
                "Yo bro, go check ton solde afta le boulot chez nous.\n"
                "Weh mon pote, les points dey ready wack pour toi!\n"
            ),
            "fr/lines.txt": (
                "Vos points de fidelite sont prets pour votre prochain achat.\n"
            ),
        },
    )
    out = tmp_path / "out"
    summary = language_ingest.import_language(zip_path, out)
    assert summary["status"] == "ok"
    assert summary["examples_total"] >= 1
    assert summary["train"] + summary["val"] == summary["examples_total"]

    jsonl = (out / "training" / "imported_language.jsonl").read_text(encoding="utf-8")
    first = json.loads(jsonl.splitlines()[0])
    assistant = first["messages"][-1]["content"]
    assert "[CIVILITE]" in assistant
    assert "[SOLDE_POINTS]" in assistant
    assert "[NOM_SECTEUR]" in assistant
    assert first["meta"]["source"] == "import_language"

    rag_chunks = json.loads(
        (out / "rag" / "imported_language_chunks.json").read_text(encoding="utf-8")
    )
    assert len(rag_chunks) >= 1
    assert all(c["kind"] == "style_example" for c in rag_chunks)


# ── discovery / pipeline ─────────────────────────────────────────────────────
def test_discover_sources_fuzzy_names(tmp_path):
    incoming = tmp_path / "incoming"
    incoming.mkdir()
    (incoming / "base_connaissances_RAG.zip").write_bytes(b"")
    (incoming / "real_language_datasets_pipeline.zip").write_bytes(b"")
    (incoming / "Catalogue Datasets.xlsx").write_bytes(b"")
    (incoming / "clients.xlsx").write_bytes(b"")
    (incoming / "guardrail-tests.xlsx").write_bytes(b"")

    found = discover_sources([incoming])
    assert found["rag"].name == "base_connaissances_RAG.zip"
    assert found["language"].name == "real_language_datasets_pipeline.zip"
    assert found["catalogue"].name == "Catalogue Datasets.xlsx"
    assert found["clients"].name == "clients.xlsx"
    assert found["guardrails"].name == "guardrail-tests.xlsx"


def test_inspect_writes_nothing(tmp_path, capsys):
    incoming = tmp_path / "incoming"
    incoming.mkdir()
    make_xlsx(
        incoming / "clients.xlsx",
        "c",
        ["Sexe", "Age", "Secteur"],
        [["F", 40, "telco"]],
    )
    out = tmp_path / "out"
    paths = ImportPaths(incoming_dir=incoming, input_dir=incoming, output_dir=out)
    pipeline.inspect(paths, only=["clients"])

    captured = capsys.readouterr().out
    assert "INSPECTION" in captured
    assert "clients" in captured.lower()
    # dry-run : aucun artefact écrit
    assert not (out / "import_summary.json").exists()


def test_run_pipeline_end_to_end(tmp_path):
    incoming = tmp_path / "incoming"
    incoming.mkdir()
    make_xlsx(
        incoming / "clients_synthetiques.xlsx",
        "c",
        ["Sexe", "Age", "Secteur"],
        [["F", 40, "telco"], ["H", 22, "sante"]],
    )
    out = tmp_path / "out"
    paths = ImportPaths(incoming_dir=incoming, input_dir=incoming, output_dir=out)
    summary = pipeline.run(paths, only=["clients"])

    assert summary["results"]["clients"]["status"] == "ok"
    assert (out / "import_summary.json").exists()
    assert "clients" not in summary["missing"]
