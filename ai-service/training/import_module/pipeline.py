"""Orchestrateur du module d'import : découverte, inspection (dry-run), exécution.

Ne touche jamais le chemin critique d'inférence : tout est batch/offline.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path

from . import catalogue, clients, guardrail_cases, language_ingest, rag_ingest
from .config import SOURCE_SPECS, ImportPaths
from .detect import detect_columns, discover_sources
from .readers import list_zip_entries, read_xlsx

logger = logging.getLogger(__name__)

# Rôles à sonder par type de source (pour l'inspection dry-run).
_INSPECT_ROLES: dict[str, list[str]] = {
    "catalogue": ["dataset_name", "description", "source", "license", "language", "sector", "rows"],
    "clients": ["id", "sex", "age", "sector", "language", "points", "name", "phone", "email"],
    "guardrails": ["text", "verdict", "reason", "language"],
}

ALL_KEYS = tuple(spec.key for spec in SOURCE_SPECS)


def _print(line: str = "") -> None:
    print(line)


def inspect(paths: ImportPaths, only: list[str] | None = None) -> dict:
    """Ouvre chaque fichier détecté et IMPRIME sa structure. N'écrit rien."""
    found = discover_sources(paths.search_dirs())
    report: dict = {"search_dirs": [str(d) for d in paths.search_dirs()], "sources": {}}

    _print("=" * 68)
    _print("EdgeAI — INSPECTION (dry-run, aucune écriture)")
    _print("Dossiers scannés (priorité incoming) :")
    for d in paths.search_dirs():
        exists = "OK" if d.is_dir() else "absent"
        _print(f"  - [{exists}] {d}")
    _print("=" * 68)

    for spec in SOURCE_SPECS:
        if only and spec.key not in only:
            continue
        path = found.get(spec.key)
        _print("")
        _print(f"### {spec.key.upper()} — {spec.description}")
        if path is None:
            _print(f"  (introuvable) — aucun {spec.kind} correspondant.")
            report["sources"][spec.key] = {"found": False}
            continue
        _print(f"  fichier : {path.name}")
        try:
            if spec.kind == "zip":
                info = _inspect_zip(path)
            else:
                info = _inspect_xlsx(path, spec.key)
        except Exception as exc:  # noqa: BLE001
            _print(f"  ERREUR de lecture : {exc}")
            report["sources"][spec.key] = {"found": True, "error": str(exc)}
            continue
        info["found"] = True
        info["file"] = str(path)
        report["sources"][spec.key] = info

    _print("")
    _print("=" * 68)
    _print("Fin inspection. Lancez sans --inspect pour produire les artefacts.")
    return report


def _inspect_zip(path: Path) -> dict:
    entries = list_zip_entries(path)
    text_like = [e for e in entries if not e.is_dir]
    _print(f"  entrées zip : {len(entries)}")
    shown = 0
    suffix_counts: dict[str, int] = {}
    for e in entries:
        if e.is_dir:
            continue
        suffix_counts[e.suffix or "(sans)"] = suffix_counts.get(e.suffix or "(sans)", 0) + 1
        if shown < 25:
            _print(f"    - {e.name} ({e.size} o)")
            shown += 1
    if len(text_like) > shown:
        _print(f"    … (+{len(text_like) - shown} autres)")
    _print(f"  extensions : {suffix_counts}")
    return {"kind": "zip", "entries": len(entries), "suffix_counts": suffix_counts}


def _inspect_xlsx(path: Path, key: str) -> dict:
    # Lecture légère : entêtes + comptage complet, seules 5 lignes chargées.
    sheets = read_xlsx(path, max_rows=5)
    roles = _INSPECT_ROLES.get(key, [])
    sheets_info: list[dict] = []
    _print(f"  feuilles : {len(sheets)}")
    for s in sheets:
        _print(f"    • '{s.name}' — {len(s.headers)} colonnes, ~{s.row_count} lignes")
        _print(f"      entêtes : {s.headers}")
        detected = detect_columns(s.headers, roles) if roles else {}
        if detected:
            mapped = {k: v for k, v in detected.items() if v}
            missing = [k for k, v in detected.items() if v is None]
            _print(f"      détecté : {mapped}")
            if missing:
                _print(f"      MANQUANT : {missing}")
        sheets_info.append(
            {
                "name": s.name,
                "headers": s.headers,
                "row_count": s.row_count,
                "detected_columns": detected,
            }
        )
    return {"kind": "xlsx", "sheets": sheets_info}


def run(
    paths: ImportPaths,
    only: list[str] | None = None,
    max_rows: int | None = None,
    strict_pii: bool = False,
    ingest_qdrant: bool = False,
) -> dict:
    """Exécute les importeurs disponibles et écrit les artefacts + un résumé."""
    found = discover_sources(paths.search_dirs())
    paths.output_dir.mkdir(parents=True, exist_ok=True)

    summary: dict = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "search_dirs": [str(d) for d in paths.search_dirs()],
        "output_dir": str(paths.output_dir),
        "results": {},
        "missing": [],
    }

    for spec in SOURCE_SPECS:
        if only and spec.key not in only:
            continue
        path = found.get(spec.key)
        if path is None:
            summary["missing"].append(spec.key)
            logger.warning("Source '%s' introuvable — ignorée.", spec.key)
            continue
        logger.info("Import '%s' depuis %s", spec.key, path.name)
        try:
            summary["results"][spec.key] = _run_one(
                spec.key, path, paths.output_dir, max_rows, strict_pii
            )
        except Exception as exc:  # noqa: BLE001
            logger.exception("Échec import '%s'", spec.key)
            summary["results"][spec.key] = {"status": "error", "reason": str(exc)}

    # Ingestion Qdrant optionnelle (batch, hors ligne) des chunks RAG produits.
    if ingest_qdrant:
        rag_chunks = paths.output_dir / "rag" / "imported_rag_chunks.json"
        summary["qdrant_ingest"] = rag_ingest.ingest_chunks_to_qdrant(rag_chunks)

    summary_path = paths.output_dir / "import_summary.json"
    summary_path.write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    summary["summary_file"] = str(summary_path)
    return summary


def _run_one(
    key: str, path: Path, out_dir: Path, max_rows: int | None, strict_pii: bool
) -> dict:
    if key == "rag":
        return rag_ingest.import_rag(path, out_dir, strict_pii=strict_pii)
    if key == "language":
        return language_ingest.import_language(path, out_dir)
    if key == "catalogue":
        return catalogue.import_catalogue(path, out_dir, max_rows=max_rows)
    if key == "clients":
        return clients.import_clients(path, out_dir, max_rows=max_rows)
    if key == "guardrails":
        return guardrail_cases.import_guardrails(path, out_dir, max_rows=max_rows)
    return {"status": "error", "reason": f"clé inconnue: {key}"}
