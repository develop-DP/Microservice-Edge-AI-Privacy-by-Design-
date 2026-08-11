# Threat model — Zero-PII EdgeIA

## Actifs

- Identifiants clients (MSISDN, email, nom)
- Historique d’achats / montants FCFA
- Données de santé
- Modèles et prompts (exfiltration)
- Logs outcomes / audit

## Menaces & mitigations

| Menace | Impact | Mitigation EdgeIA |
|--------|--------|-------------------|
| PII dans le payload API | Fuite identité | UUID seul ; validation ; pas de numéro/email dans `IncentiveRequest` |
| PII dans le prompt SLM | Fuite vers logs modèle | Profil = étiquettes ; placeholders `[CIVILITE]` ; guardrails |
| Montants / paniers bruts | Ré-identification | `avgBasketTier` uniquement ; pas de panier ligne à ligne |
| « Détection » maladie | Discrimination / illégal | Hors scope ; lexique médical bloqué côté guardrails |
| Exfiltration modèle GGUF | IP / coût | Edge local ; pas d’upload des poids ; accès réseau restreint |
| Injection prompt | Contournement guardrails | Templates figés, check placeholders, filtres sortie |
| Replay / falsification outcomes | Empoisonnement train | `audit_hash` SHA-256(userUuid\|score\|features\|ts) ; labels contrôlés |
| Logs verbeux | Fuite accidentelle | Pas de dump de PII ; features JSON = buckets |
| Accès DB outcomes | Corrélation UUID | Contrôle d’accès ; export limité ; hash pour intégrité |

## Hypothèses

- Le `userUuid` est un **pseudonyme** géré hors EdgeIA (mapping PII ↔ UUID côté LoyaltySwitch).
- Les opérateurs n’injectent pas de texte libre non filtré dans le chemin critique.
- Le edge node n’est pas compromis (sinon GGUF + JSON sont accessibles — risque résiduel accepté pour l’edge).

## Hors périmètre (accepté)

- AHP multi-experts
- Inférence bayésienne formelle
- Détection de fraude financière nominative (« détourneur de fonds »)

## Catalogue NACAM public

`GET /api/v1/nacam/**` est **permitAll** (y compris profil JWT) : le payload est un extrait de nomenclature INS Cameroun (sections / branches / types d’activité), sans PII. Risque limité à la divulgation de mapping métier EdgeIA ↔ NACAM — accepté pour la démo / soutenance.
