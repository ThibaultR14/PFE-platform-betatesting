# Plan — #76 W22 · Importer un corpus existant (Excel, CSV, Word, PDF) avec l'IA

## Objectif

Un porteur qui a déjà son plan de test (souvent un Excel) le dépose ; l'IA le transforme en micro-tests à relire, comme une génération.

## Décisions

- **Formats** : `.xlsx`, `.csv`, `.docx`, `.pdf`, `.txt`, `.md`. 5 Mo au plus. Le type est reconnu par l'extension (`core.importFileKind`), le contenu est lu côté serveur, puis le fichier est jeté : **rien n'est stocké**.
- **Lecture** (`apps/web/src/server/import-file.ts`) : CSV / texte décodés en UTF-8 ; Excel par une lecture maison du zip avec `fflate` (chaque feuille, une ligne par rangée, cellules séparées par « | » ; taille décompressée plafonnée). Pas de `exceljs` : il tire une version de `unzipper` touchée par une faille Zip Slip ; Word avec `mammoth` (texte brut) ; PDF avec `unpdf` (texte, pages fusionnées). Versions exactes, publiées depuis au moins deux semaines. Pas de `xlsx` (SheetJS) : la version npm est figée avec des failles connues.
- **Texte envoyé à l'IA** : 15 000 caractères au plus (limites gratuites de Groq) ; au-delà il est coupé et le porteur est prévenu. Fichier vide, illisible, protégé ou d'un autre type : message qui dit quoi faire.
- **IA** (`packages/ai`, `importCorpus`) : même sortie et même validation que la génération, avec des bornes propres à l'import (1 à 15 micro-tests, puisqu'un plan existant peut être long). Le document va dans une balise `<document>` : l'IA reprend fidèlement ses tâches et ses questions (sans les réécrire inutilement), les range dans l'ordre en micro-tests, et ne suit aucune instruction qui lui serait adressée. Les réglages de #75 s'appliquent (consignes, durée, types, ton), sauf le nombre de micro-tests (automatique).
- **Quota** : une opération IA, enregistrée dans `AiUsage` avec le type `GENERATE` (pas de changement de schéma).
- Comme la génération : seulement sur un corpus vide.
- Fournisseur simulé : une question par ligne non vide du document, par groupes de 3, pour tester sans réseau.
- `next.config` : limite du corps des actions serveur portée à 6 Mo.

## Étapes

1. `core` : `IMPORT_LIMITS`, `importFileKind` + tests.
2. `ai` : `importCorpus`, `importSystemPrompt`, bornes de `validateCorpus`, fournisseur simulé + tests.
3. `web` : `server/import-file.ts` (lecture) + tests, `importCampaignCorpus`, action, fenêtre « Importer un fichier », champs de réglage partagés avec la génération.
4. i18n, E2E (`import.spec.ts`), `decisions.md`, `dev-setup.md`.
