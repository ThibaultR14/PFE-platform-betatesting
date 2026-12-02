# Plan — #6 W2 · Créer et lister ses campagnes

## Objectif

Le porteur crée une campagne (nom, description du produit, lien, date limite, message d'accueil). Elle apparaît en `DRAFT` dans sa liste, avec son statut et son nombre de testeurs.

## Décisions

- **Routes** : `/app/campaigns` (liste) et `/app/campaigns/new` (création), comme dans l'issue. `/app` redirige vers `/app/campaigns`. Après la création : retour à la liste (la page de détail arrive avec W3).
- **Validation dans `packages/core`** (`parseCampaignInput`), avec Zod : même convention que `parseAnswer`, des **codes d'erreur** par champ (`required`, `tooLong`, `invalidUrl`, `pastDate`…) que le site traduit par `packages/i18n`. Le bot pourra réutiliser les limites.
  - nom : 1 à 100 caractères ;
  - description : 20 à 5 000 caractères (elle sert à la génération IA, #9) ;
  - lien : facultatif, `http(s)://` seulement, 2 000 caractères au plus ;
  - date limite : facultative, `AAAA-MM-JJ` (champ date), au plus tôt aujourd'hui. Stockée comme la **fin de ce jour à Paris** (23:59:59, `Europe/Paris`, heure d'été comprise), en UTC ;
  - message d'accueil : facultatif, 1 000 caractères au plus (il entre dans un message Discord limité à 2 000).
- **`inviteCode`** (`core.generateInviteCode`) : `XXXX-XXXX`, alphabet sans caractères ambigus (`23456789ABCDEFGHJKMNPQRSTVWXYZ`, ni 0/O, 1/I/L, ni U), tirage cryptographique sans biais. 30⁸ ≈ 6,6·10¹¹ codes. La contrainte unique de la BDD tranche : en cas de collision (P2002 sur `inviteCode`), nouvel essai, 5 au plus.
- **Formulaire** : composant client avec `useActionState` et une server action (`requireOwner()` d'abord). Les erreurs s'affichent sous chaque champ (`aria-invalid`, `aria-describedby`), les valeurs saisies sont gardées.
- **`StatusBadge`** gagne `kind="campaign"` (Brouillon, En cours, En pause, Terminée).
- Quotas (1 campagne active en Gratuit) : hors scope, W15 (#19). Une campagne en brouillon ne compte pas.

## E2E connecté

Pour tester la création de bout en bout, les tests E2E ont maintenant une session :

- le serveur E2E utilise `TEST_DATABASE_URL` (garde-fou : « test » dans le nom de la base) et un `AUTH_SECRET` propre aux tests ;
- une fixture crée un `User` en BDD et pose un cookie de session signé avec ce secret (`encode` d'Auth.js) ;
- le port E2E par défaut passe à **3100**, pour ne plus réutiliser un `pnpm dev` lancé sur 3000 (autre base, autre secret).

## Étapes

1. `core` : `invite-code.ts`, `campaign-input.ts` (+ Zod), tests unitaires.
2. `server/campaigns.ts` : `createCampaign` (avec nouvel essai), `listOwnerCampaigns` avec le nombre de testeurs. Tests d'intégration.
3. Pages `/app/campaigns`, `/app/campaigns/new`, action, formulaire, textes i18n, `StatusBadge` campagne.
4. E2E : fixture de session, création puis présence en `DRAFT`, erreurs par champ.
5. Docs : `decisions.md`, `dev-setup.md` (E2E avec Postgres).
