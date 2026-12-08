# Plan — #74 W20 · Éditeur de corpus : questions modifiables directement

## Objectif

Retour de test : après une génération IA, le porteur ne trouvait pas comment modifier les questions (on n'y accédait qu'en cliquant sur le titre du micro-test, un lien souligné au survol seulement). Créer un micro-test laissait aussi le porteur sur la liste, sans ses questions.

## Décisions

- **Carte de micro-test** : un bouton visible « Modifier les questions (n) » mène à l'éditeur des questions ; sous la carte, une liste dépliable (`<details>`) montre les questions (type + énoncé) sans quitter le corpus. Le titre reste un lien.
- **Création** : après « Ajouter », redirection vers la page des questions du nouveau micro-test.
- **Consignes** : le champ s'appelle « Ce que le testeur doit faire » (même colonne `instructions`, pas de changement de schéma). Sur la carte, elles sont précédées de ce libellé. Sur la page des questions, un encadré montre les consignes avec un bouton « Modifier » (titre, consignes, durée), qui n'existait que dans le corpus.
- Pas de changement de schéma.

## Étapes

1. `server/microtests.ts` : `getOwnerCorpus` charge les questions actives (id, type, énoncé) de chaque micro-test.
2. `microtest-card.tsx` : bouton « Modifier les questions », liste dépliable, libellé des consignes.
3. `actions.ts` / `form-state.ts` / `microtest-dialog.tsx` : l'ajout renvoie l'id, le formulaire redirige.
4. Page des questions : encadré des consignes, bouton de modification du micro-test.
5. i18n, E2E (`corpus.spec.ts`, `questions.spec.ts`), `decisions.md`.
