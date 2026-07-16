"""Module d'import EdgeAI — ingestion offline (batch) de documents fournis.

Ingère 5 types de sources (zips RAG / langues, xlsx catalogue / clients /
guardrails) en artefacts EdgeAI **Zero-PII** : chunks RAG, JSONL d'entraînement
(compatibles `training/build_dataset.py`), registre de datasets, profils clients
en buckets grossiers, et fixtures guardrails.

Tâche **hors chemin critique** (aucun impact sur la latence d'inférence) :
tout se lance via CLI (`python -m training.import_module`) ou le lanceur
`ai-service\\IMPORT-DATASETS.cmd`.
"""

from __future__ import annotations

__all__ = ["config", "detect", "readers", "pii", "pipeline"]
