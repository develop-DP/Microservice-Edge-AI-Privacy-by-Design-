"""Chemins, spécifications de fichiers et synonymes de colonnes du module d'import.

Toutes les valeurs par défaut sont dérivées relativement au dossier `ai-service`
pour rester portables (pas de chemin absolu codé en dur ailleurs qu'en secours
pour `Downloads`).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

# import_module → training → ai-service
_AI_ROOT = Path(__file__).resolve().parents[2]

DEFAULT_INCOMING_DIR = _AI_ROOT / "imports" / "incoming"
DEFAULT_OUTPUT_DIR = _AI_ROOT / "imports" / "outputs"

# Secours si aucun --input-dir : dossier Downloads de l'utilisateur courant.
DEFAULT_DOWNLOADS_DIR = Path.home() / "Downloads"


@dataclass(frozen=True)
class SourceSpec:
    """Décrit un type de source attendu et comment le reconnaître (nom flou)."""

    key: str
    kind: str  # "zip" | "xlsx"
    description: str
    # Mots-clés (normalisés) : le fichier est retenu si TOUS les groupes
    # "all_keywords" matchent, ou si un des "any_keywords" matche.
    any_keywords: tuple[str, ...] = ()
    all_keywords: tuple[str, ...] = ()


# Ordre = ordre d'exécution dans le pipeline.
SOURCE_SPECS: tuple[SourceSpec, ...] = (
    SourceSpec(
        key="rag",
        kind="zip",
        description="Base de connaissances → chunks RAG",
        any_keywords=("rag", "connaissance", "knowledge", "base_connaissances"),
    ),
    SourceSpec(
        key="language",
        kind="zip",
        description="Datasets langues (fr/camfranglais/pidgin) → JSONL + RAG",
        any_keywords=("langue", "language", "pipeline", "dataset"),
    ),
    SourceSpec(
        key="catalogue",
        kind="xlsx",
        description="Catalogue/registre des datasets réels",
        any_keywords=("catalogue", "catalog", "registre", "registry"),
    ),
    SourceSpec(
        key="clients",
        kind="xlsx",
        description="Clients synthétiques multi-secteurs → buckets Zero-PII",
        any_keywords=("client", "clientele", "profil", "synthet"),
    ),
    SourceSpec(
        key="guardrails",
        kind="xlsx",
        description="Cas de test guardrails → fixtures",
        any_keywords=("guardrail", "garde", "guard", "safety", "securite"),
    ),
)


# ── Groupes de synonymes de colonnes (détection floue) ──────────────────────
# Les clés sont des "rôles" logiques ; chaque importeur pioche les rôles utiles.
COLUMN_SYNONYMS: dict[str, tuple[str, ...]] = {
    "sex": ("sexe", "sex", "genre", "gender", "civilite", "sexe_client"),
    "age": (
        "age",
        "tranche_age",
        "tranche",
        "age_bucket",
        "agebucket",
        "classe_age",
        "age_range",
        "tranche_d_age",
        "annee_naissance",
    ),
    "sector": (
        "secteur",
        "sector",
        "domaine",
        "branche",
        "industrie",
        "industry",
        "activite",
        "secteur_activite",
        "vertical",
    ),
    "language": (
        "langue",
        "language",
        "lang",
        "registre",
        "register",
        "dialecte",
        "code_langue",
        "locale",
    ),
    "text": (
        "texte",
        "text",
        "message",
        "msg",
        "contenu",
        "content",
        "phrase",
        "sms",
        "exemple",
        "example",
        "utterance",
        "sentence",
        "input",
        "input_text",
        "entree",
    ),
    "verdict": (
        "verdict",
        "expected",
        "attendu",
        "resultat",
        "result",
        "label",
        "statut",
        "status",
        "decision",
        "expected_verdict",
        "expected_result",
        "attendu_verdict",
        "blocked",
        "is_blocked",
        "bloque",
        "safe",
        "pass",
        "valide",
    ),
    "reason": (
        "raison",
        "reason",
        "motif",
        "categorie",
        "category",
        "type",
        "cas",
        "case",
        "explication",
    ),
    "id": (
        "id",
        "uuid",
        "client_id",
        "customer_id",
        "identifiant",
        "client",
        "customer",
    ),
    "points": (
        "points",
        "solde",
        "balance",
        "solde_points",
        "available_points",
        "points_disponibles",
        "loyalty_points",
    ),
    "description": (
        "description",
        "desc",
        "resume",
        "summary",
        "details",
        "detail",
        "commentaire",
    ),
    "source": ("source", "url", "lien", "link", "provenance", "origine", "reference"),
    "license": ("licence", "license", "droits", "rights", "licence_type", "usage"),
    "rows": (
        "rows",
        "lignes",
        "nb_lignes",
        "row_count",
        "count",
        "taille",
        "size",
        "records",
        "nb_records",
        "volume",
    ),
    "dataset_name": (
        "dataset",
        "nom_dataset",
        "jeu_de_donnees",
        "nom",
        "name",
        "titre",
        "title",
        "libelle",
    ),
    "segment": ("segment", "lifecycle", "cycle_de_vie", "rfm", "segment_client"),
    "recency": ("recence", "recency", "derniere_visite", "last_seen", "anciennete"),
    "engagement": ("engagement", "ouverture", "open_rate", "reactivite", "opener"),
    "channel": ("canal", "channel", "canal_prefere", "preferred_channel", "media"),
    # Rôles PII : jamais exportés — servent uniquement à repérer/scruber.
    "name": (
        "nom",
        "name",
        "prenom",
        "fullname",
        "full_name",
        "nom_complet",
        "nom_client",
        "prenom_nom",
    ),
    "phone": (
        "telephone",
        "phone",
        "tel",
        "mobile",
        "numero",
        "gsm",
        "msisdn",
        "numero_tel",
        "contact",
        "cellulaire",
    ),
    "email": ("email", "mail", "courriel", "e_mail", "adresse_email"),
}

# Rôles considérés comme PII directe (colonnes ignorées à l'export).
PII_ROLES: frozenset[str] = frozenset({"name", "phone", "email"})

# Extensions texte lisibles dans les zips (le reste est ignoré/loggé).
TEXT_MEMBER_SUFFIXES: frozenset[str] = frozenset(
    {".txt", ".md", ".csv", ".tsv", ".json", ".jsonl", ".ndjson", ".text"}
)


@dataclass
class ImportPaths:
    """Chemins résolus pour une exécution d'import."""

    incoming_dir: Path = field(default_factory=lambda: DEFAULT_INCOMING_DIR)
    input_dir: Path = field(default_factory=lambda: DEFAULT_DOWNLOADS_DIR)
    output_dir: Path = field(default_factory=lambda: DEFAULT_OUTPUT_DIR)

    def search_dirs(self) -> list[Path]:
        """Dossiers scannés, dans l'ordre de priorité (incoming d'abord)."""
        seen: list[Path] = []
        for d in (self.incoming_dir, self.input_dir):
            if d and d not in seen:
                seen.append(d)
        return seen
