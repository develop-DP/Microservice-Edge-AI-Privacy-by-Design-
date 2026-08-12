#!/usr/bin/env bash
# Retire de l'index git les lanceurs Windows déjà ignorés (garde les fichiers disque).
# Usage: ./scripts/untrack-ignored-launchers.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

mapfile -t TRACKED < <(git ls-files '*.cmd' 'scripts/*.cmd' 'ai-service/*.cmd' 'ai-service/training/*.cmd' 'frontend/*.cmd' 2>/dev/null || true)
if [[ ${#TRACKED[@]} -eq 0 ]]; then
  echo "Aucun .cmd tracké (hors mvnw éventuel)."
  exit 0
fi

REMOVED=0
KEPT=0
for f in "${TRACKED[@]}"; do
  # Toujours garder le Maven Wrapper + DEV-HOST versionnés
  if [[ "$f" == "backend-service/mvnw.cmd" || "$f" == "DEV-HOST.cmd" || "$f" == "STOP-HOST.cmd" ]]; then
    echo "KEEP  $f"
    KEPT=$((KEPT + 1))
    continue
  fi
  # pack_colab = utilitaire training versionné (pas un lanceur stack)
  if [[ "$f" == "ai-service/training/pack_colab_dataset.cmd" ]]; then
    echo "KEEP  $f"
    KEPT=$((KEPT + 1))
    continue
  fi
  echo "UNTRACK $f"
  git rm -r --cached --quiet -- "$f" || git rm --cached --quiet -- "$f"
  REMOVED=$((REMOVED + 1))
done

echo "Done — untracked=$REMOVED kept=$KEPT"
echo "Commit suggéré : chore: untrack Windows launchers (keep scripts/*.sh)"
