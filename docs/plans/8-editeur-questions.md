# Plan — #8 W4 · Éditeur de questions et banque de questions types

## Objectif

Dans chaque micro-test : créer, modifier, supprimer et réordonner des questions des 5 types (TEXT, RATING, SINGLE, MULTI, YESNO), avec leurs choix et le caractère obligatoire. Insérer une question depuis une banque de questions types, comme une copie modifiable.

## Décisions

- **Page d'un micro-test** : `/app/campaigns/[id]/corpus/[microTestId]`. Le titre de chaque carte du corpus y mène. Micro-test archivé ou d'un autre porteur : 404.
- **Banque de questions types dans le code** (choix validé) : `packages/i18n/src/question-bank.ts` (textes français, convention « aucun texte en dur »), validée par un test avec les règles de `core`. La table `QuestionTemplate` n'est plus lue ; le seed de démo n'est pas modifié. Une question insérée est une **copie** : la modifier ne touche pas la banque.
- **Validation dans `core`** (`parseQuestionInput`, Zod), avec les limites du bot pour que rien ne soit tronqué dans Discord :
  - énoncé : 1 à 500 caractères (`PROMPT_MAX` du bot) ;
  - SINGLE et MULTI : **2 à 25 choix** (`OPTIONS_MAX`, limite d'un menu Discord), 80 caractères chacun (libellé de bouton), sans doublon (casse ignorée). Les choix vides sont ignorés. Pour les autres types, `options` = `null` ;
  - obligatoire : case à cocher.
- **Versions** (`core.nextQuestionVersion`) : si le micro-test a déjà été envoyé à au moins un testeur, toute modification effective (type, énoncé, choix, obligatoire) incrémente `version`. Le bot refuse alors un clic sur l'ancienne version et repose la question à jour (#25).
- **Type verrouillé** dès qu'une question a des réponses : changer le type mélangerait des valeurs incompatibles dans les statistiques (#14). Pour changer de type : supprimer (archivage) et recréer.
- **Supprimer** : archivée si elle a des réponses (la FK `Answer → Question` l'impose, et les réponses restent dans les résultats), effacée sinon. Verrou `FOR UPDATE` sur la question avant le comptage, comme pour les micro-tests.
- **Réordonner** : même règle que les micro-tests (`core.reorderedPositions`).
- **Liste triable commune** : le glisser-déposer de #7 devient un composant générique (`components/sortable-list.tsx`), utilisé par le corpus et par les questions. Annonces lecteur d'écran déplacées dans `web.ui.dnd` (texte générique).
- Pas de `Select` shadcn : un `<select>` natif stylé, accessible et suffisant pour 5 types.

## Étapes

1. `core/questions.ts` : `parseQuestionInput`, `nextQuestionVersion`, `questionRemovalMode` + tests.
2. `i18n/question-bank.ts` + test (chaque question type passe `parseQuestionInput`).
3. `server/questions.ts` : lecture du micro-test et de ses questions, ajout, modification (version, type verrouillé), suppression/archivage, réordonnancement, insertion depuis la banque + tests d'intégration.
4. `SortableList` générique, corpus migré dessus.
5. Page du micro-test : liste des questions, fenêtre de question (type, énoncé, choix, obligatoire), fenêtre « Insérer depuis la banque », suppression.
6. E2E : chaque type se crée, s'édite et se réordonne ; insertion depuis la banque puis modification ; refus d'un choix unique à une seule option.
7. `decisions.md`, `design.md` (QuestionEditor).
