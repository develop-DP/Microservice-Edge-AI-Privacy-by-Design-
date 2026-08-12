# Qdrant (binaire hôte)

Utilisé par `scripts/ensure-host-qdrant.sh` quand Docker n’est pas disponible
(`DEV-HOST.cmd qdrant` / `./scripts/demo-host-nodocker.sh qdrant`).

- Binaire téléchargé localement : `qdrant` (gitignored)
- Données : `../../storage/qdrant/` (gitignored)
- Config générée : `config.yaml`

Ne versionnez **pas** le binaire ni le storage.
