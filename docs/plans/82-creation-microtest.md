# Plan — #82 W23 · Page de création d'un micro-test

## Objectif

Retour de test : « Ajouter un micro-test » ne demandait qu'un titre, des consignes et une durée. Le porteur doit pouvoir construire tout le micro-test d'un coup, en choisissant le format de chaque question.

## Décisions

- **Page** `/app/campaigns/[id]/corpus/nouveau` (et non plus une fenêtre) : titre, « Ce que le testeur doit faire », durée, puis la liste des questions, éditées sur place : format (texte libre, choix unique, choix multiple, note de 1 à 5, oui/non), énoncé, choix pour les types à choix, « obligatoire », monter / descendre, retirer.
- **Ajouter une question** : un bouton par format, et « Depuis la banque » (la banque de `packages/i18n`, copiée dans le brouillon).
- **Modèles de départ** (`packages/i18n`, comme la banque, vérifiés par `core.parseQuestionInput`) : Vide, Avis rapide, QCM, Notes, Questionnaire libre. Choisir un modèle remplace les questions du brouillon (et propose un titre s'il est vide).
- **Un seul enregistrement** : `core.parseMicroTestDraft` valide le micro-test et chaque question (0 à 15 questions ; 3 à 5 conseillés, rappelé sur la page), puis le micro-test et ses questions sont créés dans une transaction. Erreurs affichées sous chaque champ, la saisie est gardée.
- Le brouillon vit dans le navigateur jusqu'à l'enregistrement (rien en base avant). La page des questions existante reste l'éditeur d'un micro-test déjà créé.
- Pas de changement de schéma.

## Étapes

1. `core` : `parseMicroTestDraft`, `MICROTEST_DRAFT_LIMITS` + tests.
2. `i18n` : modèles de départ + test de validité, textes de la page.
3. `server/microtests.ts` : `createMicroTestWithQuestions` + test d'intégration.
4. Page, composant client du brouillon, action ; « Ajouter un micro-test » mène à la page.
5. E2E, `decisions.md`, `design.md` (composant).
