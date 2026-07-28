# Placez ici votre fichier modèle GGUF (non versionné — trop lourd).
#
# Fichier recommandé (bartowski, Q4_K_M) :
#   Qwen2.5-7B-Instruct-Q4_K_M.gguf
#
# Propension SI (versionné) :
#   propensity_logreg.json   — coefficients logreg runtime
#   propensity_xgb.joblib    — optionnel (train_propensity.py)
#   propensity_metrics.json  — métriques holdout
#
# Après fine-tune LoRA (voir ../training/) :
#   loyalty-lora-Q4_K_M.gguf
#
# Montage Docker : ./ai-service/models → /models:ro
# Propension health : GET http://localhost:8000/propensity/health
