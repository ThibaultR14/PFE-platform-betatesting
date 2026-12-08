# Plan — #33 C2 · Déploiement en production

## Objectif

Le site sur Vercel, le bot et Postgres sur Railway, migrations appliquées au déploiement, application Discord et serveur commun de production. Procédure dans `docs/deploy.md`.

## Ce qui se prépare dans le dépôt (cette PR)

- **Bot : image Docker** (`apps/bot/Dockerfile`, `.dockerignore`) : Node 24, pnpm via corepack, `pnpm install --frozen-lockfile` du bot et de ses paquets (dépendances de dev comprises : `tsx` lance le TypeScript, `prisma` génère le client et applique les migrations). Une image explicite plutôt que la détection automatique de Railway : on sait ce qui est installé.
- **`railway.json`** : build par ce Dockerfile, `preDeployCommand` = `pnpm db:deploy` (migrations avant chaque mise en ligne, dans un seul service : le site ne les lance pas), redémarrage automatique en cas d'arrêt.
- **`apps/web/vercel.json`** : région des fonctions proche de la base (Railway en Europe de l'Ouest → `fra1`).
- **Connexions Postgres** : `DATABASE_POOL_MAX` (Prisma) et un pool réduit pour l'envoi pg-boss du site. Sur Vercel, chaque instance ouvre ses pools ; sans limite, quelques instances suffisent à épuiser les ~100 connexions de Railway.
- **Import (#76)** : 4 Mo au plus, sous la limite de 4,5 Mo du corps des requêtes Vercel (5 Mo aurait échoué en production).
- **Discord** : la permission « Créer une invitation » (`CREATE_INSTANT_INVITE`) est nécessaire au bot pour ajouter un testeur au serveur commun (`guilds.join`) ; elle manquait dans `dev-setup.md`.
- **`docs/deploy.md`** : comptes, ordre des étapes, variables de chaque service, Discord, Stripe, vérifications, mise à jour, retour arrière, coûts.

## Ce qui se fait à la main (hors dépôt)

Création des projets Railway et Vercel, de l'application Discord de production et du serveur commun, du webhook Stripe, saisie des secrets. Suivre `docs/deploy.md`.

## Étapes

1. Dockerfile, `.dockerignore`, `railway.json` ; build et lancement de l'image en local contre la base Docker.
2. `vercel.json`, pools de connexions, limite d'import.
3. `docs/deploy.md`, `dev-setup.md`, `.env.example`, `architecture.md`, `decisions.md`.
