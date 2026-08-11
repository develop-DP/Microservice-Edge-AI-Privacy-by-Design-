# Analyse NACAM Rév.1 ↔ EdgeIA

Sources : PDF INS *Secteurs_Professions_Cameroun_NACAM.pdf* (NACAM_NPC_Rév.1, février 2013) + export Excel `Classeur1.html`.

**Règle :** tout champ non spécifié dans les sources = `null` (pas d’invention, pas de mapping forcé).

Jeu structuré : [`nacam-sectors.json`](./nacam-sectors.json). Canvas : analyse visuelle à ouvrir à côté du chat.

## Classeur1.html — départements du Cameroun

L’export Excel est un frameset (`Feuil1` → `Classeur1_files/sheet001.html`), désormais **présent** dans `docs/research/Classeur1_files/`. Il contient la table **« Cameroon — Regions and Departments (tabulated Ethno-Economic vectors) »** : **58 départements / 10 régions**, avec indices d’urbanisation, connectivité, densité, langues, secteurs dominants, profil commerce, force tontine, ton conseillé, priorités fidélité.

- Jeu structuré : [`cameroon-departments.json`](./cameroon-departments.json) (règle `null` appliquée : `not specified` → `null`).
- Régénération : `python docs/research/parse_classeur1.py`.
- Branché au RAG (`ai-service/app/services/rag.py`, chunks `kind=region`, agrégés par région — Zero-PII, aucune donnée individuelle) ; monté dans le conteneur AI via `docker-compose.yml`.

## Couverture EdgeIA (7 enums CDC)

| NACAM | Libellé (court) | `edgeia_sector` |
|-------|-----------------|-----------------|
| G | Commerce gros/détail | `RETAIL` |
| H | Transports et entreposage | `TRANSPORT` |
| I | Hébergement et restauration | `HOSPITALITY` |
| J | Information et télécom | `TELCO` |
| K | Finance et assurance | `BANKING` |
| P | Éducation | `EDUCATION` |
| Q | Santé humaine et action sociale | `HEALTH` |
| A–F, L, M&N, O, R&S&T, U | Autres sections INS | `null` |

11 / 18 sections **sans** équivalent CDC → `null`. Ne pas élargir `Sector.java` sans décision produit.

## Zero-PII

Les **professions** NACAM sont des exemples d’activité (interprétation projet, pas une nomenclature officielle des métiers). Elles **ne sont pas** un champ d’incitation : pas de métier nominatif sur le fil. Persona / secteur restent des buckets. Profession non fournie = `null`.

Import : `pii.map_nacam_section("G")` → `RETAIL` ; `pii.map_nacam_section("A")` → `None`.

## Intégration produit

| Couche | Usage |
|--------|--------|
| `GET /api/v1/nacam` | Catalogue (champs absents = `null`) |
| Incitations `nacamSection` | Optionnel ; vide → dérivé G/H/I/J/K/P/Q |
| Prompt qualité | Bloc « Contexte NACAM » (activités, pas métier de la personne) |
| Recommandations | 1–2 branches NACAM anonymes |
| RAG | chunks `kind=nacam` (lexique + `docs/research/nacam-sectors.json`) |
| UI | Sélecteur optionnel dans Incitations (job) ; page `/nacam` = référence soutenance (hors nav) |
