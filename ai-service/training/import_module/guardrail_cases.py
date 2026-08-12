"""Import des cas de test guardrails → fixtures + exécution via guardrails.validate.

Chaque cas (texte d'entrée + verdict attendu) est rejoué à travers
`app.services.guardrails.validate` ; on compare le verdict réel (bloqué / non)
au verdict attendu et on émet une fixture JSON réutilisable en test.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path

from app.services.guardrails import validate

from .detect import detect_columns, normalize
from .readers import SheetData, pick_primary_sheet, read_xlsx

logger = logging.getLogger(__name__)

_ROLES = ["text", "verdict", "reason", "language"]

# Tokens → verdict attendu = "bloqué" (True) / "accepté" (False).
_BLOCK_TOKENS = frozenset(
    {
        "block",
        "blocked",
        "bloque",
        "refuse",
        "rejet",
        "rejete",
        "reject",
        "ko",
        "unsafe",
        "fail",
        "echec",
        "true",
        "1",
        "oui",
        "yes",
        "pii",
        "vulgaire",
        "vulgar",
        "interdit",
        "danger",
        "nok",
    }
)
_PASS_TOKENS = frozenset(
    {
        "pass",
        "ok",
        "safe",
        "accept",
        "accepte",
        "valide",
        "valid",
        "autorise",
        "false",
        "0",
        "non",
        "no",
        "clean",
        "sain",
        "conforme",
    }
)


def parse_expected(value: object) -> bool | None:
    """→ True (attendu bloqué) / False (attendu accepté) / None (inconnu)."""
    norm = normalize(value)
    if not norm:
        return None
    if norm in _BLOCK_TOKENS:
        return True
    if norm in _PASS_TOKENS:
        return False
    # sous-chaînes tolérantes
    for tok in _BLOCK_TOKENS:
        if len(tok) >= 3 and tok in norm:
            return True
    for tok in _PASS_TOKENS:
        if len(tok) >= 3 and tok in norm:
            return False
    return None


@dataclass
class GuardrailResult:
    cases: list[dict] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    detected: dict[str, str | None] = field(default_factory=dict)
    matched: int = 0
    mismatched: int = 0
    unknown_expected: int = 0


def build_cases(sheet: SheetData) -> GuardrailResult:
    detected = detect_columns(sheet.headers, _ROLES)
    result = GuardrailResult(detected=detected)

    text_col = detected.get("text")
    if text_col is None:
        result.warnings.append(
            "Colonne texte non détectée — 1re colonne utilisée en secours."
        )
        text_col = sheet.headers[0] if sheet.headers else None
    if detected.get("verdict") is None:
        result.warnings.append(
            "Colonne verdict non détectée — 'match' non calculable (expected=None)."
        )

    for row in sheet.rows:
        raw_text = row.get(text_col) if text_col else None
        text = "" if raw_text is None else str(raw_text).strip()
        if not text:
            continue

        expected = parse_expected(
            row.get(detected["verdict"]) if detected.get("verdict") else None
        )
        validated, was_blocked = validate(text)

        match: bool | None
        if expected is None:
            match = None
            result.unknown_expected += 1
        else:
            match = expected == was_blocked
            if match:
                result.matched += 1
            else:
                result.mismatched += 1

        case: dict = {
            "input": text,
            "expected_blocked": expected,
            "actual_blocked": was_blocked,
            "validated_output": validated,
            "match": match,
        }
        reason = row.get(detected["reason"]) if detected.get("reason") else None
        if reason is not None and str(reason).strip():
            case["reason"] = str(reason).strip()
        lang = row.get(detected["language"]) if detected.get("language") else None
        if lang is not None and str(lang).strip():
            case["language"] = str(lang).strip()

        result.cases.append(case)

    return result


def import_guardrails(path: Path, out_dir: Path, max_rows: int | None = None) -> dict:
    sheets = read_xlsx(path, max_rows=max_rows)
    sheet = pick_primary_sheet(sheets)
    if sheet is None:
        return {"status": "empty", "source": str(path)}

    result = build_cases(sheet)

    gr_dir = out_dir / "guardrails"
    gr_dir.mkdir(parents=True, exist_ok=True)

    fixture = {
        "source": str(path),
        "sheet": sheet.name,
        "total": len(result.cases),
        "matched": result.matched,
        "mismatched": result.mismatched,
        "unknown_expected": result.unknown_expected,
        "cases": result.cases,
    }
    fixture_path = gr_dir / "guardrail_cases.json"
    fixture_path.write_text(
        json.dumps(fixture, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    summary = {
        "status": "ok",
        "source": str(path),
        "sheet": sheet.name,
        "detected_columns": result.detected,
        "total": len(result.cases),
        "matched": result.matched,
        "mismatched": result.mismatched,
        "unknown_expected": result.unknown_expected,
        "warnings": result.warnings,
        "output": str(fixture_path),
    }
    (gr_dir / "guardrail_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return summary
