@echo off
:: Arrête proprement la stack LoyaltySwitch Edge-AI
:: Usage : STOP.cmd          — arrête les conteneurs (données conservées)
::         STOP.cmd clean     — arrête + supprime les volumes (reset complet)
setlocal
cd /d "%~dp0"
title LoyaltySwitch — Arrêt

echo.
if /i "%~1"=="clean" (
    echo [STOP] Arrêt + suppression des volumes...
    docker compose down --volumes --remove-orphans --timeout 15
    echo [OK] Stack arrêtée, volumes supprimés.
    echo      Prochain DEMO-REAL.cmd recréera la base de données.
) else (
    echo [STOP] Arrêt de la stack ^(données conservées^)...
    docker compose down --remove-orphans --timeout 15
    echo [OK] Stack arrêtée.
    echo      Relancez avec DEMO-REAL.cmd
)
echo.
endlocal
