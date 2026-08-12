# Python 3.12 — EdgeIA (sans venv312 tracké)

Le dépôt **ne versionne plus** `venv312/` (~247 Mo). Utilisez un Python 3.12 local.

## Linux / macOS / Cloud Agent

```bash
python3.12 --version   # ≥ 3.12
python3.12 -m pip install -r ai-service/requirements.txt
# training propensity uniquement :
python3.12 -m pip install -r ai-service/training/requirements-train.txt
```

Propensity retrain :

```bash
cd ai-service/training
python3.12 generate_propensity_synth.py --n 4000 --seed 42
python3.12 train_propensity.py --copy-backend
```

## Windows

1. Installer [Python 3.12](https://www.python.org/downloads/) (cocher « Add to PATH »).
2. Créer un venv **local** (non commit) :

```bat
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -r ai-service\requirements.txt
```

3. Optionnel GGUF / llama-cpp : lancer `SETUP-PY312-GGUF.cmd` (lanceur machine-local, gitignored).

Priorité de résolution Python dans les scripts :

1. `PY` / `PYTHON` env
2. `.venv\Scripts\python.exe` (ai-service ou racine)
3. `py -3.12`
4. `python3.12` / `python`

`venv312\` reste utilisable en local s’il existe déjà, mais il ne doit plus être ajouté à git.
