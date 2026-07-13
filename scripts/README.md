# Scripts utilitaires monorepo
#
# **Préférer Command Prompt** (`cmd.exe`) — voir `docs/shell-windows.md`.
# L’agent Shell Cursor reste bloqué sous GPO AllSigned (wrapper `.ps1`).
#
# cleanup-legacy.cmd — supprime les miroirs vides/résiduels `edgeAI/` et `backend/`
#   à la racine (PAS le package Java `com.loyaltyswitch.edgeAI` dans `backend-service/`)
#
# validate-all.cmd — cleanup + npm test + pytest (+ venv) + mvn compile/verify
#   Usage : `cmd.exe /c scripts\validate-all.cmd`
#   Skip verify Maven long : `set SKIP_VERIFY=1` puis relancer
#
# START-PIPELINE.cmd / LANCER-PIPELINE.cmd (racine) — validate → docker → pages → observability
#
# fix-execution-policy.cmd — tente RemoteSigned CurrentUser (souvent écrasé par GPO)
#
# debug_pfe_gaps.py — sonde statique des écarts PFE (auth/gateway/OTEL/qdrant/stream)
#
# Suivi sprints : docs/sprints.md
