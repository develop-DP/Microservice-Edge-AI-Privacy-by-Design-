# Model card — EdgeIA (SLM + propension)

## Résumé

EdgeIA produit des **micro-incitations SMS** fidélité (Cameroun) via :

1. **Score SI(t) hybride** : `(1−α)·règles ethno + α·ML` (α≈0.3)
2. **SLM GGUF** (ex. Qwen2.5-7B Q4) pour le **texte** du message, avec RAG + few-shot + guardrails Zero-PII

Ce n’est **pas** un diagnostic médical ni un modèle d’identité.

## Modèles

| Composant | Artefact | Entrée | Sortie |
|-----------|----------|--------|--------|
| Règles ethno | `ScoreEngine` + calendrier / stats CM | secteurs, points, événements, tontine, buckets PbD | `ruleScore` ∈ [0,1] |
| Propension logreg | `propensity_logreg.json` (`logreg-ethno-v2`) | vecteur Zero-PII (~50 dims) | `mlScore` ∈ [0,1] |
| Propension XGB (opt.) | `propensity_xgb.joblib` via AI `/propensity/score` | même vecteur | proba |
| SLM | GGUF local / stub | template + profil étiquettes + RAG | SMS avec placeholders |

## Features Zero-PII

Uniquement des **buckets / étiquettes** (persona, achats, panier tier, horaire, device, etc.).  
Pas de nom, téléphone, email, montant FCFA brut, ni panier détaillé.

### Profilage progressif et champs abstraits
Conformément à la loi 2024/017 sur la protection des données personnelles (Cameroun) et au principe de minimisation, des champs optionnels abstraits (`preferredLanguage`, `culturalArea`, `channelPreference`, `personaTag`, `rewardTypePreference`, `liquiditySelfReport`) peuvent être collectés progressivement via un parcours récompensé (value exchange).
Ces champs font l'objet d'un consentement explicite de l'utilisateur. Ils ne sont jamais stockés en clair (Zero-PII) et font l'objet d'une validation stricte au niveau de la passerelle pour bloquer toute donnée sensible.

## Limites

- Les poids PbD étendus sont **neutres (~0)** jusqu’au retrain (`train_propensity.py`) — le modèle courant `logreg-trained-v3` / XGB inclut déjà les dims calendrier ethno.
- Le SLM peut halluciner : les **guardrails** (placeholders, lexique médical, PII) + `polish_sms_template` sont obligatoires.
- Pas d’apprentissage online du GGUF ; le feedback sert à **retrain offline** de la propension.
- **LoRA** : scripts Colab prêts ; artefact `loyalty-lora-*.gguf` **non livré** → ne pas le présenter comme fait.
- RAG Qdrant : embeddings **hash-ngram-384** offline (PbD) ; BGE-M3 optionnel hors chemin critique.
- Biais possibles si le synthétique ethno ne reflète pas la population réelle — calibrer avec `outcomes` labellisés.

## Évaluation

- Latency / throughput : benchmark backend
- Propension : AUC / logloss sur holdout synth + feedback JSONL
- Zero-PII : tests profil (pas d’UUID/points bruts dans la ligne profil) + guardrails

## Contact / version

Artefacts versionnés dans le dépôt (`model_id` dans JSON propension). Mettre à jour cette fiche après chaque retrain significatif.
