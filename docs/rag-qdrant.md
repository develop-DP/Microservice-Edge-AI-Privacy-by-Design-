# RAG Qdrant — profil `qdrant`

## Comportement

| Mode | Condition | Backend |
|------|-----------|---------|
| Lexique local | défaut (`QDRANT_ENABLED=false`) | `lexicon-local` — JSON `ai-service/data/cultural_lexicon.json` |
| Qdrant vectoriel | `QDRANT_ENABLED=true` (+ Docker ou binaire hôte) | `qdrant` — embeddings **hash-ngram-384** au boot |

Au démarrage de l’ai-service, si Qdrant est activé :
1. Connexion `QDRANT_HOST` / `QDRANT_PORT`
2. Création (ou recreation si dim ≠ 384) de la collection `cultural_lexicon`
3. Upsert de tous les chunks du lexique (`ensure_qdrant_index`)
4. `POST /rag/query` et chat `use_rag` passent par similarité cosinus

Health expose aussi :
- `embedding_backend` : `hash-ngram-384` (référence edge offline)
- `embedding_dim` : `384`

Dépendance : `qdrant-client` dans `requirements.txt`.

Option neural (hors chemin critique PFE) : `requirements-full.txt` + BGE-M3 / LlamaIndex
si la collection est en dim 768/1024. Sinon le chemin hash-ngram reste la référence **Privacy-by-Design**
(pas d’appel cloud, déterministe, rejouable).

## Lancement

```bash
# Hybride recommandé
./scripts/demo-host.sh qdrant
# Windows
DEV-HOST.cmd qdrant
# Sans Docker : binaire hôte
./scripts/demo-host.sh nodocker qdrant
```

Vérifier :
```bash
curl -s http://127.0.0.1:8000/health
# → rag_backend=qdrant, qdrant_connected=true,
#   embedding_backend=hash-ngram-384, embedding_dim=384
```

## Discours jury (honnête)

- **Ce que c’est** : index vectoriel ethno local (secteur, langue, calendrier, tons).
- **Ce que ce n’est pas** : encodeur sémantique type BGE en prod cloud.
- Suffisant pour la démo PFE Zero-PII edge ; évolutif vers BGE-M3 si GPU/RAM disponibles.
