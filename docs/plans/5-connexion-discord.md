# Plan — #5 W1 · Connexion porteur avec Discord

## Objectif

Le porteur se connecte avec Discord. `/app/...` est réservé aux porteurs connectés, avec un en-tête (nom, avatar, déconnexion). Les données sont toujours filtrées par propriétaire côté serveur.

## Décisions

- **Auth.js v5** (`next-auth@5.0.0-beta.32`, compatible Next 16), provider Discord, scopes `identify email`.
- **Sessions JWT, sans adapter Prisma** (choix validé). Le cookie chiffré contient l'id de notre `User`. À la connexion, le callback `jwt` crée ou met à jour le `User` par `discordId`. Le schéma ne change pas : pas de tables `Account`/`Session`/`VerificationToken`.
- **Deux niveaux de contrôle** (recommandation de Next 16) :
  1. `src/proxy.ts` (ex-`middleware`) : contrôle optimiste sur le cookie, et redirection de `/app/*` vers `/connexion?callbackUrl=…`. Pas de BDD ;
  2. couche d'accès aux données `src/server/` : `requireOwner()` relit le `User` en BDD (un utilisateur supprimé est déconnecté). Toutes les lectures de données porteur prennent `ownerId` et filtrent dessus (`getOwnerCampaign`, `listOwnerCampaigns`).
- Le profil Discord est converti en champs `User` par `core.ownerFromDiscordProfile` (fonction pure : nom affiché `global_name` sinon `username`, URL d'avatar du CDN, avatar par défaut sinon).
- Le site passe dans `apps/web/src/` (`src/app`, `src/proxy.ts`, `src/server`) : les tests Vitest ne cherchent que dans `{apps,packages}/*/src/**`.

## Étapes

1. Déplacer `app/` vers `src/app/`, `@/*` vers `./src/*`.
2. Dépendances web : `next-auth`, `@microbeta/db`, `server-only`. Ajouter `@microbeta/db` à `transpilePackages`.
3. `core/src/owner.ts` + test unitaire.
4. `src/auth.ts` (config Auth.js), `src/app/api/auth/[...nextauth]/route.ts`, `src/proxy.ts`.
5. `src/server/owner.ts` (`upsertOwner`, `findOwner`), `src/server/session.ts` (`getOwner`, `requireOwner`), `src/server/campaigns.ts` (lectures filtrées par propriétaire).
6. Pages : `/connexion` (bouton « Se connecter avec Discord », erreur éventuelle), `/app/layout.tsx` (en-tête, avatar, déconnexion), `/app/page.tsx` (liste de ses campagnes, vide pour l'instant, remplacée par W2).
7. Textes dans `packages/i18n` (vouvoiement).
8. Tests :
   - unitaire : `ownerFromDiscordProfile` ;
   - intégration : `upsertOwner` crée puis met à jour sans doublon ; un porteur ne voit ni ne lit les campagnes d'un autre ;
   - E2E : `/app` redirige vers `/connexion`, la page affiche le bouton Discord.
   - Manuel : connexion puis déconnexion avec une vraie application Discord.
9. `docs/decisions.md`, `docs/dev-setup.md` (redirect URI Discord), `.env.example`.

## Hors scope

- Design system (#1) : en-tête minimal en Tailwind, repris avec shadcn plus tard.
- Création de campagne (W2).
