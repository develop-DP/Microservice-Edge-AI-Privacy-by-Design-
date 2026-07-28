@echo off
cd /d "%~dp0"
echo === Generate synth propensity (PbD dims) ===
python generate_propensity_synth.py --n 4000 --seed 42
if errorlevel 1 exit /b 1
echo.
echo === Train logreg (+ XGB if available) ===
python train_propensity.py
if errorlevel 1 exit /b 1
echo.
echo === Copy logreg to ai-service/models (if not already) ===
if exist "..\models" (
  copy /Y "..\models\propensity_logreg.json" "..\models\propensity_logreg.json" >nul 2>&1
)
if exist "dataset\propensity_synth.jsonl" if exist "..\models\propensity_logreg.json" (
  copy /Y "..\models\propensity_logreg.json" "..\models\propensity_logreg.json" >nul
)
echo Done.
exit /b 0
