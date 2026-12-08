# Plan — #70 W18 · Page d'accueil publique et connexion de développement

## Objectif

Un visiteur non connecté comprend le produit et se connecte avec Discord en un clic depuis l'accueil. En local, on se connecte sans configurer Discord, sous l'identité d'un porteur de la BDD locale (données de démo).

## Décisions

- **Accueil (`/`)** : en-tête (logo, « Se connecter » ou « Mon espace »), présentation avec le bouton « Se connecter avec Discord » (action serveur `signIn("discord")`, retour sur `/app/campaigns`), « Comment ça marche » en 4 étapes, « Et vos testeurs ? », offres Gratuit et Pro (limites lues dans `PLAN_LIMITS`, sans prix : pas d'appel Stripe sur une page publique), pied de page avec la confidentialité. Un aperçu d'un micro-test dans Discord, en HTML, illustre le produit. Tous les textes dans `packages/i18n`.
- **Connexion de développement** : fournisseur Auth.js `Credentials` d'id `dev`, ajouté **seulement si `NODE_ENV === "development"`** (`next dev`). Next remplace `NODE_ENV` au build : en production (`next build`, Vercel, CI), le fournisseur n'existe pas. `authorize` revérifie la condition et relit le porteur en BDD par son id.
- La page `/connexion` affiche en local la liste des porteurs de la BDD (20 au plus), un bouton par porteur. Base vide : un message renvoie à `pnpm db:seed`.
- Sans `AUTH_DISCORD_ID` en local, le bouton Discord reste affiché (il échoue avec l'erreur de configuration déjà gérée) ; la connexion de dev marche quand même.
- Pas de changement de schéma.

## Étapes

1. `server/dev-login.ts` : `devLoginEnabled()`, `devLoginOwners()`.
2. `auth.ts` : fournisseur `dev` conditionnel.
3. `/connexion` : section « Connexion de développement ».
4. `/` : nouvelle page d'accueil, textes i18n.
5. E2E : accueil non connecté et connecté ; connexion de dev en local ; absence du fournisseur en CI (build de production).
6. Docs : `dev-setup.md` (se connecter sans Discord), `decisions.md`, roadmap.
