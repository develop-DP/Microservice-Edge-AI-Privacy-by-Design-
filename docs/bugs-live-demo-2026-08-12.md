# Bugs — démo live GGUF + Qdrant (2026-08-12)

Contexte : stack **hôte** opérationnelle (`stub_mode=false`, `model_loaded=true`,
`qdrant_connected=true`, `rag_backend=qdrant`, `embedding_backend=hash-ngram-384`).
Docker **conteneurs** non démarrables sur la VM cloud agent (overlayfs).

Vidéo : `edgeia-live-gguf-qdrant-demo.mp4`

## Preuves runtime OK

| Check | Résultat |
|-------|----------|
| AI `/health` | GGUF chargé, Qdrant connected |
| Incentive fast | ~16–32 ms, placeholders Zero-PII |
| Incentive qualité GGUF | ~34–79 s, placeholders OK après polish |
| RAG `/rag/query` | 4 chunks Qdrant |
| Chat GGUF | ~10–64 s, guardrails OK |
| Benchmark fast | avg ~32 ms, piiLeakCount=0 |
| Propensity | `xgb-v1` |

## Bugs / écarts relevés

### Blockers / environnement

1. **[BLOCKER][ENV]** Docker Desktop de l’utilisateur Windows ≠ Docker de la VM cloud.
   Sur la VM agent : `overlayfs mount invalid argument` / whiteout `operation not permitted`
   → `postgres`/`redis`/`qdrant`/`keycloak` containers **impossibles**.
   → Contournement : stack hôte (`DEV-HOST.cmd qdrant` + binaire Qdrant) ou Docker **sur la machine Windows**.

2. **[BUG][ENV]** Utilisateur `ubuntu` hors groupe `docker` → `permission denied` sans `sudo`
   (secondaire ; même avec sudo, overlayfs casse).

### Infra / Qdrant

3. **[BUG][Qdrant]** `GET :6333/dashboard` → **404** (pas de dossier `static` Web UI sur binaire musl hôte).
   Utiliser `:6333/` et `:6333/collections`.

4. **[LIMIT][RAG]** Embeddings `hash-ngram-384` (offline PbD) ≠ encodeur sémantique BGE.
   Ranking parfois discutable (chunks génériques retail avant lexique ramadan).

### Backend / AI

5. **[BUG][AI]** Sorties GGUF peuvent encore finir par des accroches génériques
   (« Profitez-en! ») — polish coupe les queues hallucinées type NACAM, mais pas tout le style LoRA-absent.

6. **[BUG][AI]** Latence GGUF CPU 7B : **30–80 s** par requête ; concurrence → `inference_busy`
   / file d’attente (attendu, mais UX à mieux expliquer).

7. **[BUG][BE]** Benchmark historique sans `fastMode` saturait le verrou GGUF (corrigé :
   `BenchmarkService` force `fastMode=true`). Relancer un backend **rebuildé** requis sur machines anciennes.

### Frontend UI

8. **[BUG][UI]** Dashboard « LATENCE AVG » affiche « — » même après benchmark (pas de lien
   stats session ↔ résultat `/benchmark`).

9. **[BUG][UI]** Toasts « Incitation générée… » disparaissent trop vite (<3 s).

10. **[BUG][UI]** Benchmark : libellé « Profil de latences » peu lisible / distribution visuelle faible.

11. **[BUG][UI]** `/events` : pastilles calendrier tous les jours ; clic ne montre pas le détail événement.

12. **[BUG][UI]** `/audit` onglets « Guardrails (0) » / « Système (0) » restent à 0 malgré activité
    (catégorisation incomplete des logs).

13. **[BUG][UI]** Chat : bannière « Modèle occupé ~Ns » correcte techniquement, libellé peu pédagogique
    pour le jury (confusion with crash).

14. **[STYLE]** ~~Inter~~ → corrigé : Space Grotesk uniquement (`index.html` + `index.css`).

15. **[UX][Windows]** `DEV-HOST.cmd qdrant full` ignore le 2ᵉ argument ; message d’avertissement ajouté
    mais utilisateurs peuvent encore se tromper. Ports occupés → `STOP-HOST.cmd` obligatoire.

16. **[BUG][UI]** Timers de génération erratiques : le bouton / chat affiche parfois « ~26 s »
    dès le clic (réutilise `busy_ms` d’une requête GGUF précédente encore chaude).

### Non-bugs (à ne pas présenter comme défauts)

- Mode rapide ≪ GGUF en latence : **voulu** (discours PFE).
- LoRA absent : **bonus non livré**, pas une régression.
- H2 `nodocker` au lieu de Postgres quand Docker KO : fallback attendu.

## Actions recommandées (priorisées)

| Prio | Action |
|------|--------|
| P0 | Sur Surface : `STOP-HOST.cmd` → `DEV-HOST.cmd qdrant` (Docker Desktop pour `full`) |
| P1 | Brancher KPI dashboard sur dernier benchmark / health |
| P1 | Détail clic calendrier `/events` |
| P2 | Catégoriser audit Guardrails/Système |
| P2 | Remplacer Inter par police expressive déjà prévue |
| P3 | Packager Web UI Qdrant ou retirer le lien dashboard |
