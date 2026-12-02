# Plan — #7 W3 · Éditeur de micro-tests (manuel)

## Objectif

Page campagne, onglet « Corpus » : ajouter, modifier (titre, consignes, durée estimée), supprimer et réordonner les micro-tests. L'ordre tient après rechargement. Supprimer un micro-test déjà envoyé l'archive.

## Décisions

- **Routes** : `/app/campaigns/[id]` redirige vers `/app/campaigns/[id]/corpus`. Un layout de campagne porte le nom, le statut et les onglets (seul « Corpus » existe pour l'instant). Les lignes de la liste des campagnes deviennent des liens.
- **Règles dans `packages/core`** (`corpus.ts`) :
  - `parseMicroTestInput` (Zod) : titre 1 à 120 caractères, consignes facultatives (2 000 au plus), durée de 1 à 30 minutes. Codes d'erreur par champ, comme pour les campagnes ;
  - `reorderedPositions(activeIds, requestedIds)` : la nouvelle liste doit contenir exactement les micro-tests actifs, sinon refus (onglet resté ouvert pendant qu'un autre ajoutait ou supprimait) ;
  - `removalMode(assignmentCount)` : `archive` dès qu'un assignment existe (envoyé **ou seulement planifié** : la clé étrangère `Assignment → MicroTest` interdit la suppression, et le scheduler passe l'assignment planifié en `SKIPPED`), sinon `delete`.
- **Positions** : les micro-tests actifs sont renumérotés 0..n-1 dans une transaction. Les archivés gardent leur position, ignorée partout (`core.activeInOrder`). Un nouveau micro-test prend la position max + 1.
- **Suppression sûre** : si le bot crée un assignment entre le comptage et la suppression, la clé étrangère refuse au commit ; on archive alors à la place.
- **Propriétaire** : chaque fonction de `server/microtests.ts` prend l'id du porteur et vérifie que la campagne lui appartient.
- **Glisser-déposer** : `@dnd-kit/core` + `@dnd-kit/sortable`, souris, tactile et **clavier** (poignée, Espace, flèches, Espace). Annonces pour lecteurs d'écran en français (i18n). L'ordre affiché change tout de suite ; si le serveur refuse, il revient en arrière avec une notification.
- **Modification d'un micro-test déjà envoyé** : autorisée (titre, consignes, durée). Les questions et leurs versions arrivent avec W4 (#8).
- Pas de restauration d'un micro-test archivé dans cette issue.

## Étapes

1. `core/corpus.ts` + tests unitaires.
2. `server/microtests.ts` (lecture du corpus, ajout, modification, suppression ou archivage, réordonnancement) + tests d'intégration (propriétaire, archive/suppression, ordre).
3. Layout campagne, onglet Corpus, `MicroTestCard`, fenêtres d'ajout/modification/suppression, server actions.
4. Textes i18n.
5. E2E : ajout, modification, réordonnancement au clavier puis rechargement, suppression d'un micro-test non envoyé, archivage d'un micro-test envoyé.
6. `decisions.md`, `design.md` (MicroTestCard).
