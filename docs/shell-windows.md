# Shell Windows (Cursor) — AllSigned / GPO

## Contexte

Sur cette machine, `Get-ExecutionPolicy -List` montre une politique effective **AllSigned** imposée par **GPO** (`MachinePolicy` / `UserPolicy`).

- `Set-ExecutionPolicy -Scope Process Bypass` est **écrasé** : l’effective policy reste AllSigned.
- `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` **ne suffit pas** non plus face à une GPO plus restrictive.

## Fix durable (IT / GPO)

Demander à l’équipe IT de modifier la GPO PowerShell Execution Policy vers **RemoteSigned** (ou moins restrictif selon la charte), au niveau Machine ou User selon ce qui s’applique.

Ne pas tenter de modifier MachinePolicy localement : seuls les admins domaine / GPO le peuvent.

## Contournement Cursor (terminal intégré)

Dans les settings utilisateur Cursor :

- `terminal.integrated.defaultProfile.windows` = `"Command Prompt"`
- profil **Command Prompt** pointant vers `cmd.exe`

Les nouveaux terminaux intégrés démarrent en **cmd**, sans passer par l’ExecutionPolicy PowerShell.

Ouvrir un **nouveau** terminal après le changement (ou recharger la fenêtre Cursor).

## Limite : Shell agent Cursor

L’agent Shell de Cursor peut encore wrapper certaines commandes dans un script `.ps1`. Dans ce cas :

- le contournement cmd du terminal intégré **ne s’applique pas** ;
- seuls un changement GPO (IT) ou l’exécution manuelle via **cmd** hors agent résolvent le blocage.
