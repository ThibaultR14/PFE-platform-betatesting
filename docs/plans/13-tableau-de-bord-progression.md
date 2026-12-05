# Plan — #13 W9 · Tableau de bord : progression par testeur

## Objectif

Un onglet **Tableau de bord**, ouvert par défaut sur une campagne : taux de complétion global, et une matrice testeurs × micro-tests où chaque case montre l'état de l'envoi. La page se rafraîchit seule toutes les ~30 s.

## Décisions

- **Calculs dans `core`** (`core/progress.ts`) :
  - `completionRate` : micro-tests actifs terminés / (testeurs comptés × micro-tests actifs). Les testeurs **désinscrits** (`OPTED_OUT`) sont exclus ; inactifs et injoignables comptent (c'est ce que le porteur doit voir). Micro-tests archivés ignorés. `null` sans testeur ou sans micro-test ;
  - « **En retard** » n'est pas un statut enregistré : un micro-test envoyé (`SENT` ou `IN_PROGRESS`) est en retard quand la première relance est due (`reminder1Hours` après l'envoi). Case `LATE` dans la matrice ;
  - `progressMatrix` : une case par micro-test actif, dans l'ordre du corpus ; `NONE` si pas encore attribué.
- **Affichage** : colonne testeur avec son `StatusBadge` (invité, actif, en pause, inactif, injoignable, désinscrit) et « n / total » ; une case par micro-test avec le `StatusBadge` d'envoi, plus un badge « En retard » (ton alerte, icône). Tableau HTML accessible (`caption`, en-têtes `scope`), défilement horizontal si beaucoup de micro-tests. Compteurs par statut testeur au-dessus.
- **Rafraîchissement** : composant client `AutoRefresh`, `router.refresh()` toutes les 30 s quand l'onglet du navigateur est visible (et dès qu'il le redevient), avec l'heure de la dernière mise à jour. Pas de WebSocket.
- **Seed** : le critère « chaque statut s'affiche correctement avec les données du seed » est vérifié par un test d'intégration qui lance le seed (date fixe) puis lit la progression. `@microbeta/db` exporte le seed en sous-chemin (`@microbeta/db/seed`) pour ce test.
- La page `/app/campaigns/<id>` mène au tableau de bord (et non plus au corpus).

## Étapes

1. `core/progress.ts` + tests.
2. `server/progress.ts` + test d'intégration (seed, propriétaire).
3. Onglet Tableau de bord, `ProgressMatrix`, badge « En retard », `AutoRefresh`, i18n.
4. E2E : chaque statut affiché, taux de complétion, rafraîchissement.
5. `design.md` (`ProgressMatrix`), `architecture.md`, `decisions.md`.
