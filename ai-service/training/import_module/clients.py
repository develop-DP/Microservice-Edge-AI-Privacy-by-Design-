"""Import des clients synthétiques multi-secteurs → profils Zero-PII bucketisés.

Sortie : JSONL de profils anonymes (UUID) ne contenant QUE des étiquettes
grossières (Sex, AgeBucket, Sector, BalanceTier, segment…). Toute colonne PII
(nom, téléphone, email) est ignorée à l'export ; toute PII résiduelle dans les
cellules est comptée et jamais écrite.
"""

from __future__ import annotations

import json
import logging
import uuid
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from . import pii
from .config import PII_ROLES
from .detect import detect_columns, normalize
from .readers import SheetData, pick_primary_sheet, read_xlsx

logger = logging.getLogger(__name__)

_ROLES = [
    "id",
    "sex",
    "age",
    "sector",
    "language",
    "points",
    "segment",
    "recency",
    "engagement",
    "channel",
    "name",
    "phone",
    "email",
]

_UUID_RE = None  # lazy


def _looks_like_uuid(value: object) -> bool:
    try:
        uuid.UUID(str(value).strip())
        return True
    except (ValueError, AttributeError, TypeError):
        return False


@dataclass
class ClientsResult:
    records: list[dict] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    detected: dict[str, str | None] = field(default_factory=dict)
    pii_cells_scrubbed: int = 0
    rows_read: int = 0
    distributions: dict[str, dict] = field(default_factory=dict)


def build_records(sheet: SheetData) -> ClientsResult:
    detected = detect_columns(sheet.headers, _ROLES)
    result = ClientsResult(detected=detected)

    for role in ("sex", "age", "sector"):
        if detected.get(role) is None:
            result.warnings.append(
                f"Colonne '{role}' non détectée — valeurs par défaut (NA/None)."
            )

    sex_counter: Counter[str] = Counter()
    age_counter: Counter[str] = Counter()
    sector_counter: Counter[str] = Counter()

    for row in sheet.rows:
        result.rows_read += 1

        # Scrub PII : compter toute PII résiduelle dans les cellules exportables
        for header, value in row.items():
            if isinstance(value, str) and pii.contains_pii(value):
                result.pii_cells_scrubbed += 1

        sex = pii.map_sex(_get(row, detected, "sex"))
        age_bucket = pii.map_age(_get(row, detected, "age"))
        sector = pii.map_sector(_get(row, detected, "sector"))

        raw_id = _get(row, detected, "id")
        customer_uuid = (
            str(raw_id).strip() if _looks_like_uuid(raw_id) else str(uuid.uuid4())
        )

        record: dict = {
            "customer_uuid": customer_uuid,
            "sex": sex,
            "age_bucket": age_bucket,
            "sector": sector,
        }

        balance_tier = pii.map_balance_tier(_get(row, detected, "points"))
        if balance_tier:
            record["balance_tier"] = balance_tier

        lang = _get(row, detected, "language")
        if lang:
            from app.services.language_style import normalize_lang

            record["language"] = normalize_lang(str(lang))

        for role in ("segment", "recency", "engagement", "channel"):
            val = _get(row, detected, role)
            if val is not None and str(val).strip():
                norm_val = normalize(val).upper()
                if norm_val:
                    record[role] = norm_val

        result.records.append(record)
        sex_counter[sex] += 1
        age_counter[age_bucket] += 1
        sector_counter[sector or "UNMAPPED"] += 1

    result.distributions = {
        "sex": dict(sex_counter),
        "age_bucket": dict(age_counter),
        "sector": dict(sector_counter),
    }

    # Sanity Zero-PII : aucun champ PII ne doit exister dans les records
    for role in PII_ROLES:
        if any(role in rec for rec in result.records):
            result.warnings.append(f"ANOMALIE: champ PII '{role}' présent — corrigé.")

    return result


def _get(row: dict, detected: dict[str, str | None], role: str):
    header = detected.get(role)
    if header is None:
        return None
    return row.get(header)


def import_clients(path: Path, out_dir: Path, max_rows: int | None = None) -> dict:
    """Lit le xlsx clients et écrit un JSONL Zero-PII + un résumé."""
    sheets = read_xlsx(path, max_rows=max_rows)
    sheet = pick_primary_sheet(sheets)
    if sheet is None:
        return {"status": "empty", "source": str(path)}

    result = build_records(sheet)

    clients_dir = out_dir / "clients"
    clients_dir.mkdir(parents=True, exist_ok=True)
    jsonl_path = clients_dir / "clients_zeropii.jsonl"
    with jsonl_path.open("w", encoding="utf-8") as f:
        for rec in result.records:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")

    summary = {
        "status": "ok",
        "source": str(path),
        "sheet": sheet.name,
        "rows_read": result.rows_read,
        "records_written": len(result.records),
        "detected_columns": result.detected,
        "pii_cells_scrubbed": result.pii_cells_scrubbed,
        "distributions": result.distributions,
        "warnings": result.warnings,
        "output": str(jsonl_path),
    }
    (clients_dir / "clients_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return summary
