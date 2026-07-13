# RAG Qdrant — profil `qdrant`

## Comportement

| Mode | Condition | Backend |
|------|-----------|---------|
| Lexique local | défaut (`QDRANT_ENABLED=false`) | `lexicon-local` — JSON `ai-service/data/cultural_lexicon.json` |
| Qdrant vectoriel | profil Compose + `QDRANT_ENABLED=true` | `qdrant` — embeddings hash dim=64 au boot |

Au démarrage de l’ai-service, si Qdrant est activé :
1. Connexion `QDRANT_HOST` / `QDRANT_PORT`
2. Création collection `cultural_lexicon` si absente
3. Upsert de tous les chunks du lexique (`ensure_qdrant_index`)
4. `POST /rag/query` et chat `use_rag` passent par similarité cosinus

Dépendance : `qdrant-client` dans `requirements.txt` (image stub **et** gguf).

Image `gguf` + `requirements-full` : chemin LlamaIndex/HuggingFace (BGE) tenté si la collection a une dim « modèle » ; sinon le chemin hash MVP reste utilisé.

## Lancement

```bash
QDRANT_ENABLED=true docker compose --profile qdrant up -d --build ai-service qdrant
# ou stack complète :
QDRANT_ENABLED=true docker compose --profile qdrant up --build
```

Vérifier :
```bash
curl -s http://localhost:8000/health
# → "rag_backend": "qdrant", "qdrant_connected": true
```

## Limites MVP

- Embeddings **hash déterministes** (pas BGE-m3) en mode léger — suffisant pour démo PFE.
- Pour embeddings HF : `AI_BUILD_TARGET=gguf` + dépendances full + réindex éventuelle.
