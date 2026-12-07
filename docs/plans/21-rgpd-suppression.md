# Plan — #21 W17 · RGPD : suppression des données d'un testeur

## Objectif

Le porteur et l'admin peuvent supprimer définitivement les données d'un testeur, sur demande (SPEC, « RGPD »). Il faut toujours une confirmation. Après la suppression, il ne reste plus aucune donnée personnelle du testeur en BDD, et les statistiques du tableau de bord se recalculent sans lui.

## Décisions

- **Suppression réelle**, pas une anonymisation : on supprime la ligne `Tester`. Le schéma propage déjà la suppression (`onDelete: Cascade`) à `Assignment`, `Answer`, `TesterQuestion` et `OutboundMessage`. Il n'y a donc pas de migration, et la PR ne touche pas au schéma.
- Les réponses du testeur disparaissent aussi : les textes libres peuvent contenir des données personnelles. Le tableau de bord, les résultats et l'export CSV sont calculés à la volée, ils suivent sans rien à faire.
- **Les tâches pg-boss restent sûres** : `send-welcome`, `send-microtest` et l'enregistrement des réponses relisent la BDD et ne font rien si le testeur ou l'assignment n'existe plus (`unknownTester`, `unknownAssignment`). Leurs payloads ne contiennent que des ids opaques.
- **Côté porteur** : un bouton « Supprimer les données » sur chaque ligne de la matrice du tableau de bord, avec une fenêtre de confirmation qui nomme le testeur. La suppression n'est possible que pour un testeur d'une campagne du porteur connecté. Sinon, la réponse est `notFound`.
- **Côté admin** : une section « Supprimer les données d'un testeur » sur `/admin`. L'admin saisit l'id Discord numérique du testeur (la personne qui fait la demande le connaît, mais pas forcément la campagne). La page liste toutes ses participations (campagne, porteur, pseudo, statut, nombre de réponses), puis un bouton avec confirmation les supprime toutes.
- L'id Discord saisi est validé dans `core` (`parseDiscordUserId` : 17 à 20 chiffres).
- **Hors de portée** : les messages privés déjà reçus sur Discord. Ils sont dans la conversation du testeur, qui peut les effacer lui-même. Le testeur peut aussi revenir plus tard par le lien d'invitation : il repasse alors par l'accord.
- **Aucune trace de la suppression** n'est gardée : un journal avec l'id Discord serait lui-même une donnée personnelle.

## Étapes

1. `core/admin.ts` : `parseDiscordUserId`, avec ses tests.
2. `server/tester-deletion.ts` :
   - `deleteOwnerTester(ownerId, testerId)`, qui renvoie `deleted` ou `notFound` ;
   - `findTesterRecords(discordUserId)` et `deleteTesterRecords(discordUserId)` pour l'admin ;
   - tests d'intégration : plus aucune ligne liée au testeur, plus aucune trace de son id Discord, de son pseudo ni de son email, progression recalculée, autre porteur refusé.
3. Server actions :
   - porteur : `dashboard/actions.ts`, avec `requireOwner` ;
   - admin : `admin/actions.ts`, avec `requireAdmin`.
4. UI : la fenêtre de confirmation dans la matrice, la section admin (recherche en GET `?discordId=`) et l'i18n.
5. E2E : suppression côté porteur (la ligne disparaît, le compteur baisse) et côté admin.
6. Mettre à jour `docs/decisions.md` et `docs/architecture.md`.
