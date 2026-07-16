@echo off
REM ============================================================
REM  GENERATE-LIVRABLES.cmd
REM  Produit les 3 documents Word du PFE (selon Note-Documents-Livrables) :
REM    01_Cahier_de_charges_technique.docx
REM    02_Cahier_d_analyse.docx
REM    03_Cahier_de_conception.docx
REM  Double-clic depuis l'Explorateur Windows (hors Cursor / GPO).
REM ============================================================
setlocal
cd /d "%~dp0"

echo.
echo === LoyaltySwitch Edge-AI — Generation des livrables academiques ===
echo.

set "ASSETS=%USERPROFILE%\.cursor\projects\c-Users-surface-OneDrive-Desktop-edgeIA\assets"
set "DIAG=docs\livrables\diagrammes"

if not exist "%DIAG%" mkdir "%DIAG%"

echo [1/3] Copie des diagrammes et maquettes...
if exist "%ASSETS%\diag-architecture.png" (
  for %%F in (
    diag-architecture.png:architecture.png
    diag-cas-utilisation.png:cas-utilisation.png
    diag-sequence-incentive.png:sequence-incentive.png
    diag-classes.png:classes.png
    diag-deploiement.png:deploiement.png
    diag-activite-zeropii.png:activite-zeropii.png
    diag-classes-analyse.png:classes-analyse.png
    diag-classes-conception.png:classes-conception.png
    diag-objets.png:objets.png
    diag-composants.png:composants.png
    diag-gantt.png:gantt.png
    sds-generer-incitation.png:sds-generer-incitation.png
    sds-chat-sse.png:sds-chat-sse.png
    maquette-login.png:maquette-login.png
    maquette-dashboard.png:maquette-dashboard.png
    maquette-incentive.png:maquette-incentive.png
  ) do (
    for /f "tokens=1,2 delims=:" %%A in ("%%F") do (
      if exist "%ASSETS%\%%A" copy /Y "%ASSETS%\%%A" "%DIAG%\%%B" >nul
    )
  )
  echo       OK — diagrammes copies.
) else (
  echo       ATTENTION: assets Cursor introuvables — utilisation des PNG deja presents.
)

echo [2/3] Installation python-docx...
python -m pip install python-docx --quiet
if errorlevel 1 (
  echo ERREUR: Python introuvable. Installez Python 3 puis relancez.
  pause
  exit /b 1
)

echo [3/3] Generation des 3 fichiers .docx...
python "docs\livrables\build_livrables.py"
if errorlevel 1 (
  echo ERREUR lors de la generation.
  pause
  exit /b 1
)

echo.
echo === Termine ===
echo Dossier:
echo   %CD%\docs\livrables\
echo.
echo Fichiers:
echo   01_Cahier_de_charges_technique.docx
echo   02_Cahier_d_analyse.docx
echo   03_Cahier_de_conception.docx
echo.
explorer "docs\livrables"
pause
