# Plan — #10 W6 · Découpage du corpus en micro-tests par l'IA

## Objectif

Le porteur a un corpus trop gros ou mal réparti (par ex. un seul micro-test de 15 questions écrit à la main). « Découper avec l'IA » propose de regrouper ses questions en micro-tests de ~5 minutes (3 à 5 questions chacun). Un écran avant / après lui montre la proposition ; il l'applique ou l'abandonne, puis la modifie dans l'éditeur (W3, W4).

## Décisions

- **L'IA ne réécrit pas les questions, elle les range.** Elle reçoit les questions avec un identifiant court (`q1`, `q2`…) et renvoie des micro-tests (titre, consignes, durée) qui citent ces identifiants. Les questions gardent leur id, leur texte et leur version : aucune n'est perdue ni modifiée en douce.
- **Règle de découpage dans `core`** (`core/split.ts`, `checkSplit`) : chaque question apparaît exactement une fois, aucune n'est inventée, chaque micro-test a 3 à 5 questions (`MICROTEST_QUESTIONS`). Utilisée deux fois : pour valider la réponse de l'IA (erreurs renvoyées au modèle pour la nouvelle tentative), et côté serveur avant d'appliquer.
- **Périmètre** : seuls les micro-tests actifs **sans aucun assignment** (jamais planifiés ni envoyés) sont découpés. Ceux déjà attribués à un testeur restent tels quels, en tête du corpus ; les nouveaux micro-tests viennent après. Il faut au moins 3 questions à découper, sinon le bouton explique pourquoi.
- **`packages/ai`** : `splitIntoMicroTests` (`split.ts`), même boucle que la génération (une seule nouvelle tentative avec la liste des erreurs, `onUsage` à chaque appel facturé). La boucle commune est extraite dans `retry.ts`. `AiUsage.kind = SPLIT` (déjà dans le schéma : pas de migration). Le fournisseur simulé découpe dans l'ordre, par paquets de 3 à 5.
- **Deux temps côté site** :
  1. `proposeSplit` (server action) : lit les micro-tests découpables, appelle l'IA, renvoie l'avant et l'après (avec les énoncés) sans rien enregistrer ;
  2. `applySplit` : reçoit la proposition (titres, consignes, durées, ids de questions), **revérifie tout** (propriétaire, `parseMicroTestInput`, `checkSplit` contre les questions actuelles), verrouille la campagne et les micro-tests (`FOR UPDATE`, comme la suppression : un assignment en cours de création est attendu), recompte les assignments, puis crée les nouveaux micro-tests, y déplace les questions et efface les anciens. Si le corpus a changé entre-temps : `changed`, rien n'est modifié.
- **Écran avant / après** : une grande fenêtre (deux colonnes, une seule sur mobile), « Appliquer le découpage », « Proposer un autre découpage », « Annuler ». Après application, le brouillon est dans l'éditeur habituel.

## Étapes

1. `core/split.ts` + tests (partition, doublon, question perdue ou inventée, taille des groupes).
2. `ai/retry.ts` (boucle extraite de `corpus.ts`), `ai/split.ts` + tests (IA simulée : chaque micro-test a 3 à 5 questions et aucune n'est perdue ; nouvelle tentative ; refus ; coût), fournisseur simulé.
3. `server/split.ts` + tests d'intégration (proposition, application, micro-tests attribués intacts, corpus changé, propriétaire, `AiUsage`).
4. Fenêtre « Découper avec l'IA » (i18n), E2E avec `AI_PROVIDER=fake`.
5. `decisions.md`, `architecture.md`.
