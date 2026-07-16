"""Détection floue : noms de fichiers, en-têtes de colonnes, sélection.

Aucune dépendance lourde ici (pur stdlib) — sûr pour l'import du package même
sans openpyxl/pandas installés.
"""

from __future__ import annotations

import difflib
import re
import unicodedata
from pathlib import Path

from .config import COLUMN_SYNONYMS, SOURCE_SPECS, SourceSpec


def normalize(value: object) -> str:
    """Normalise une chaîne : minuscules, sans accents, alphanum → underscores."""
    if value is None:
        return ""
    s = str(value).strip().lower()
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"[^a-z0-9]+", "_", s)
    return s.strip("_")


def match_column(headers: list[str], role: str) -> str | None:
    """Retourne l'en-tête original correspondant au rôle logique, ou None.

    Stratégie : égalité normalisée → sous-chaîne → proximité difflib (0.84).
    """
    synonyms = COLUMN_SYNONYMS.get(role, ())
    if not synonyms:
        return None
    norm_syn = [normalize(s) for s in synonyms]
    norm_map: list[tuple[str, str]] = [(h, normalize(h)) for h in headers]

    # 1) égalité exacte (normalisée)
    for orig, norm in norm_map:
        if norm in norm_syn:
            return orig
    # 2) sous-chaîne dans un sens ou l'autre (évite les faux positifs trop courts)
    for orig, norm in norm_map:
        if not norm:
            continue
        for syn in norm_syn:
            if len(syn) < 3:
                continue
            if syn in norm or (len(norm) >= 3 and norm in syn):
                return orig
    # 3) proximité floue
    norm_headers = [n for _, n in norm_map if n]
    for syn in norm_syn:
        close = difflib.get_close_matches(syn, norm_headers, n=1, cutoff=0.84)
        if close:
            for orig, norm in norm_map:
                if norm == close[0]:
                    return orig
    return None


def detect_columns(headers: list[str], roles: list[str]) -> dict[str, str | None]:
    """Mappe chaque rôle demandé vers un en-tête détecté (ou None)."""
    return {role: match_column(headers, role) for role in roles}


def _filename_matches(spec: SourceSpec, norm_name: str) -> int:
    """Score de correspondance nom de fichier ↔ spec (0 = pas de match)."""
    score = 0
    for kw in spec.any_keywords:
        if normalize(kw) in norm_name:
            score += 1
    return score


def discover_sources(search_dirs: list[Path]) -> dict[str, Path]:
    """Trouve le meilleur fichier pour chaque clé de source.

    Scanne les dossiers dans l'ordre (incoming prioritaire). Un fichier n'est
    associé qu'à une seule clé (le meilleur score, extension cohérente).
    """
    found: dict[str, Path] = {}
    used: set[Path] = set()
    for directory in search_dirs:
        if not directory or not directory.is_dir():
            continue
        candidates = sorted(
            p for p in directory.iterdir() if p.is_file() and not p.name.startswith("~$")
        )
        for spec in SOURCE_SPECS:
            if spec.key in found:
                continue
            best: tuple[int, Path] | None = None
            for path in candidates:
                if path in used:
                    continue
                suffix = path.suffix.lower()
                if spec.kind == "zip" and suffix != ".zip":
                    continue
                if spec.kind == "xlsx" and suffix not in (".xlsx", ".xlsm"):
                    continue
                score = _filename_matches(spec, normalize(path.stem))
                if score <= 0:
                    continue
                if best is None or score > best[0]:
                    best = (score, path)
            if best is not None:
                found[spec.key] = best[1]
                used.add(best[1])
    return found
