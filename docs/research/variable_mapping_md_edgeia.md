# Mapping Privacy-by-Design MD ↔ EdgeIA

Table de correspondance entre les variables du document de recherche Privacy-by-Design et l’implémentation EdgeIA (Zero-PII).

| Variable MD | Champ EdgeIA | Statut | Notes |
|-------------|--------------|--------|-------|
| User ID pseudonyme | `userUuid` (UUID) | ✅ | Jamais de nom / téléphone / email |
| Sex (bucket) | `sex` (`H`/`F`/`NA`) | ✅ | Pas de valeur nominale |
| Age (bucket) | `ageBucket` | ✅ | Tranches, pas d’âge exact |
| Lifecycle / RFM segment | `lifecycleSegment` | ✅ | NEW…DORMANT |
| Balance / points tier | `balanceTier` / dérivé de `availablePoints` | ✅ | Palier, pas IBAN |
| Recency | `recency` | ✅ | RECENT / LAPSED |
| Engagement | `engagement` | ✅ | HIGH_OPENER / LOW_OPENER |
| Channel preference | `preferredChannel` / `channels` | ✅ | Étiquette canal, pas de MSISDN |
| Tontine member / phase / freq | `tontineMember`, `tontinePhase`, `tontineFreq`, `daysToNextTontine` | ✅ | Zero-PII, pas de nom de groupe |
| Persona | `persona` | ✅ | JEUNE_URBAIN…NA |
| Past purchases | `pastPurchasesBucket` | ✅ | Buckets NONE…HIGH_11_PLUS (pas de compteur exact obligatoire) |
| Average basket | `avgBasketTier` | ✅ | LOW/MEDIUM/HIGH — **jamais** montant FCFA brut |
| Time of day | `timeOfDayBucket` | ✅ | MORNING…NIGHT |
| Reward type preference | `rewardTypePreference` | ✅ | DISCOUNT…NA |
| Availability window | `availabilityWindow` | ✅ | ANY / BUSINESS_HOURS / EVENING_ONLY |
| Device type | `deviceType` | ✅ | FEATURE_PHONE / SMARTPHONE / NA |
| Last redeemed (coarsened) | `daysSinceLastRedeem` | ✅ | 0–365 jours, pas de timestamp nominatif |
| Cultural calendar | événements `CulturalContext` + RAG ethno | ✅ | PAYDAY, FESTIVAL, TONTINE… |
| Language / vernacular | `languageCode` | ✅ | fr / en / camfranglais / pidgin |
| Audit trail | `incentive_outcome.audit_hash` | ✅ | SHA-256(userUuid\|score\|features\|ts) |
| Health risk flag (maladie) | — | ❌ hors scope | Guardrails médicaux ; **pas** de détection de maladie |
| AHP expert weights | — | ❌ hors scope | SI hybride règles + logreg/XGB |
| Bayesian formal posterior | — | ❌ hors scope | Logreg / XGB propensity |
| Raw basket amounts / carts | — | ❌ hors scope | Identifiants potentiels |
| Profession / métier NACAM | — | `null` | Analyse INS uniquement ; **pas** persisté (Zero-PII). Mapping : [`nacam-edgeia-analyse.md`](./nacam-edgeia-analyse.md) |
| Section NACAM hors CDC (A–F, L, M&N, O, R&S&T, U) | `edgeia_sector` | `null` | Pas de Sector inventé |
| Département / région (Classeur1) | RAG `kind=region` | Agrégé par région | Vecteurs ethno-économiques **collectifs** (indices, langues, tontine) — aucune donnée individuelle. `not specified` → `null` ([`cameroon-departments.json`](./cameroon-departments.json)) |

## Propagation

- **Profil SLM** : `UserProfileDescriptor` → étiquettes `persona=…`, `achats=…`, `panier=…`, etc.
- **Propension** : `PropensityFeatures` one-hot (dims PbD en fin de vecteur, `model_id` `logreg-ethno-v2`)
- **Outcomes** : snapshot JSON features + `audit_hash` (Flyway `V5`)
