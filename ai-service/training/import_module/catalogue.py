"""Import du catalogue de datasets réels → registre JSON.

Extrait, par feuille, un enregistrement par ligne avec les champs détectés
(nom, description, source, licence, langue, secteur, volume) + les colonnes
brutes restantes conservées sous 'extra' (après scrub PII défensif).
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from . import pii
from .detect import detect_columns
from .readers import SheetData, read_xlsx

logger = logging.getLogger(__name__)

_ROLES = [
    "dataset_name",
    "description",
    "source",
    "license",
    "language",
    "sector",
    "rows",
]


@dataclass
class CatalogueResult:
    datasets: list[dict] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    sheets_meta: list[dict] = field(default_factory=list)


def build_registry(sheets: list[SheetData]) -> CatalogueResult:
    result = CatalogueResult()
    for sheet in sheets:
        if sheet.row_count == 0:
            continue
        detected = detect_columns(sheet.headers, _ROLES)
        result.sheets_meta.append(
            {"sheet": sheet.name, "detected_columns": detected, "rows": sheet.row_count}
        )
        mapped_headers = {h for h in detected.values() if h}
        for row in sheet.rows:
            record: dict = {"sheet": sheet.name}
            for role in _ROLES:
                header = detected.get(role)
                if header is None:
                    continue
                value = row.get(header)
                if value is None or str(value).strip() == "":
                    continue
                record[role] = pii.redact_pii(str(value)) if isinstance(value, str) else value

            # champs restants → extra (scrub défensif)
            extra: dict = {}
            for header, value in row.items():
                if header in mapped_headers:
                    continue
                if value is None or str(value).strip() == "":
                    continue
                extra[header] = (
                    pii.redact_pii(str(value)) if isinstance(value, str) else value
                )
            if extra:
                record["extra"] = extra

            # normalise secteur si présent
            if record.get("sector"):
                record["sector_mapped"] = pii.map_sector(record["sector"])

            if len(record) > 1:  # au-delà de "sheet"
                result.datasets.append(record)

    if not result.datasets:
        result.warnings.append("Aucun enregistrement de dataset détecté dans le catalogue.")
    return result


def import_catalogue(path: Path, out_dir: Path, max_rows: int | None = None) -> dict:
    sheets = read_xlsx(path, max_rows=max_rows)
    result = build_registry(sheets)

    cat_dir = out_dir / "catalogue"
    cat_dir.mkdir(parents=True, exist_ok=True)
    registry = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": str(path),
        "sheets": result.sheets_meta,
        "count": len(result.datasets),
        "datasets": result.datasets,
    }
    registry_path = cat_dir / "datasets_registry.json"
    registry_path.write_text(
        json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    return {
        "status": "ok",
        "source": str(path),
        "sheets": [s["sheet"] for s in result.sheets_meta],
        "count": len(result.datasets),
        "warnings": result.warnings,
        "output": str(registry_path),
    }
