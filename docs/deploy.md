# Déployer en production

Le site sur **Vercel**, le bot et Postgres sur **Railway** (voir `docs/architecture.md`). Ce guide couvre le premier déploiement, les mises à jour et le retour arrière. Compte environ 1 h la première fois.

| Service  | Hébergeur             | Construit avec                        | Mis à jour                                 |
| -------- | --------------------- | ------------------------------------- | ------------------------------------------ |
| Site     | Vercel                | Next.js, dossier `apps/web`           | à chaque push sur `main`                   |
| Bot      | Railway               | `apps/bot/Dockerfile`, `railway.json` | à chaque push sur `main`                   |
| Postgres | Railway (même projet) | service PostgreSQL géré               | migrations avant chaque déploiement du bot |

Les **migrations** sont appliquées par le bot (`preDeployCommand` de `railway.json` : `pnpm db:deploy`), avant que la nouvelle version démarre. Le site ne les lance jamais.

## 0. Avant de commencer

- Comptes : Railway, Vercel (connectés à GitHub), Discord, Groq, Stripe (mode test).
- Générer deux secrets, à garder dans un gestionnaire de mots de passe (jamais dans le dépôt ni dans une issue) :

  ```bash
  openssl rand -base64 32   # AUTH_SECRET (site seulement)
  openssl rand -base64 32   # TESTER_LINK_SECRET (le même pour le site et le bot)
  ```

- Choisir l'adresse du site. Par défaut : `https://<projet>.vercel.app` (ex. `https://pipette-pfe.vercel.app`). Elle sert à Discord, Stripe et au bot : la fixer avant l'étape 2. Ci-dessous, `<SITE>` désigne cette adresse, sans `/` final.

## 1. Railway : Postgres

1. https://railway.com → **New Project** → **Deploy PostgreSQL**. Région : **EU West (Amsterdam)** (proche de la région `fra1` des fonctions Vercel, réglée dans `apps/web/vercel.json`).
2. Dans le service Postgres, onglet **Variables** : on utilisera `DATABASE_URL` (réseau interne, pour le bot) et `DATABASE_PUBLIC_URL` (accès externe, pour Vercel).

## 2. Discord : application et serveur de production

Une application **distincte** des bots de test de chacun (`docs/dev-setup.md`).

1. https://discord.com/developers/applications → **New Application** : `Pipette`.
   - **General Information** : icône `docs/brand/bot-avatar.png` ; copier l'**Application ID** → `DISCORD_APPLICATION_ID`.
   - **Bot** : nom `Pipette`, avatar `docs/brand/bot-avatar.png` ; **Reset Token** → `DISCORD_BOT_TOKEN`. Les trois _Privileged Gateway Intents_ restent désactivés.
   - **OAuth2** : **Client ID** → `AUTH_DISCORD_ID`, **Reset Secret** → `AUTH_DISCORD_SECRET`. **Redirects** : `<SITE>/api/auth/callback/discord` et `<SITE>/join/callback`.
2. Créer le **serveur commun** (celui que rejoignent les testeurs), ex. « Pipette · Testeurs ». Clic droit sur le serveur → **Copier l'identifiant** → `DISCORD_HUB_GUILD_ID`. Dans **Paramètres du serveur → Confidentialité**, garder **Autoriser les messages privés des membres** activé : sinon le bot ne peut pas écrire aux testeurs.
3. Inviter le bot : **OAuth2 → URL Generator**, scopes `bot` et `applications.commands`, permissions **View Channels, Send Messages, Embed Links, Read Message History, Create Instant Invite**. _Create Instant Invite_ est indispensable : sans elle, Discord refuse d'ajouter un testeur au serveur quand il accepte une invitation.

## 3. Railway : le bot

1. Dans le même projet : **+ Create** → **GitHub Repo** → le dépôt. Railway lit `railway.json` à la racine : build par `apps/bot/Dockerfile`, migrations avant chaque déploiement, redémarrage automatique.
2. **Settings** : branche **`main`** ; pas de domaine public (le bot n'écoute aucun port).
3. **Variables** :

   | Variable                 | Valeur                                                       |
   | ------------------------ | ------------------------------------------------------------ |
   | `DATABASE_URL`           | `${{Postgres.DATABASE_URL}}` (référence au service Postgres) |
   | `DISCORD_BOT_TOKEN`      | étape 2                                                      |
   | `DISCORD_APPLICATION_ID` | étape 2                                                      |
   | `DISCORD_HUB_GUILD_ID`   | étape 2                                                      |
   | `PUBLIC_WEB_URL`         | `<SITE>`                                                     |
   | `TESTER_LINK_SECRET`     | étape 0 (le même que le site)                                |
   | `RESEND_API_KEY`         | resend.com → API Keys (testeurs par email #107, secours #30) |
   | `EMAIL_FROM`             | `Pipette <bot@<domaine vérifié chez Resend>>`                |

4. **Deploy**. Dans les journaux : la phase _pre-deploy_ affiche les migrations appliquées, puis `[bot] Bot connecté en tant que Pipette#…` et `[bot] workers pg-boss démarrés`. Le bot apparaît en ligne dans le serveur commun.

### Emails (Resend)

Les testeurs inscrits par email (#107) reçoivent tout par Resend : confirmation, micro-tests, relances, réponses du porteur.

- **Domaine vérifié obligatoire** : resend.com → **Domains** → ajouter le domaine et ses enregistrements DNS (SPF, DKIM). Sans lui, Resend n'écrit qu'à l'adresse de votre compte et refuse les autres (403). En attendant, mettre `TESTER_EMAIL_SIGNUP="off"` sur Vercel : la page d'invitation ne propose que Discord.
- **Offre gratuite : 100 emails par jour, 3 000 par mois.** Compter 1 email par micro-test et par testeur, plus la confirmation et les relances. Au-delà, les envois échouent (visibles dans `/admin`). Les micro-tests repartent tout seuls quand le quota se libère ; une confirmation perdue se redemande en se réinscrivant.
- `PUBLIC_WEB_URL` et `TESTER_LINK_SECRET` sont indispensables sur Railway : les emails ne sont faits que de liens vers le site. Changer `TESTER_LINK_SECRET` invalide tous les liens déjà envoyés.

## 4. Vercel : le site

1. https://vercel.com/new → importer le dépôt. **Root Directory** : `apps/web` (Vercel détecte Next.js et pnpm ; laisser les commandes par défaut). **Node.js** : 24.x (Settings → Build and Deployment).
2. **Functions** : _Fluid compute_ activé (par défaut sur les nouveaux projets). La génération et l'import par l'IA peuvent durer jusqu'à 2 minutes (`maxDuration = 120`).
3. **Environment Variables**, portée **Production** seulement (les déploiements de prévisualisation ne doivent pas toucher la base de production) :

   | Variable                   | Valeur                                                                        |
   | -------------------------- | ----------------------------------------------------------------------------- |
   | `DATABASE_URL`             | `DATABASE_PUBLIC_URL` du Postgres Railway                                     |
   | `DATABASE_POOL_MAX`        | `3` (chaque instance Vercel ouvre son pool ; Railway accepte ~100 connexions) |
   | `AUTH_SECRET`              | étape 0                                                                       |
   | `AUTH_URL`                 | `<SITE>`                                                                      |
   | `AUTH_DISCORD_ID`          | étape 2                                                                       |
   | `AUTH_DISCORD_SECRET`      | étape 2                                                                       |
   | `DISCORD_BOT_TOKEN`        | étape 2 (le site ajoute les testeurs au serveur commun)                       |
   | `DISCORD_HUB_GUILD_ID`     | étape 2                                                                       |
   | `TESTER_LINK_SECRET`       | étape 0 (le même que le bot)                                                  |
   | `GROQ_API_KEY`             | console.groq.com → API Keys                                                   |
   | `STRIPE_SECRET_KEY`        | étape 5                                                                       |
   | `STRIPE_WEBHOOK_SECRET`    | étape 5                                                                       |
   | `STRIPE_PRICE_PRO_MONTHLY` | étape 5                                                                       |
   | `ADMIN_DISCORD_IDS`        | vos deux ids Discord, séparés par une virgule                                 |
   | `TESTER_EMAIL_SIGNUP`      | `off` tant que Resend n'a pas de domaine vérifié, sinon ne pas la définir     |

   **Ne pas définir** en production : `DISCORD_API`, `STRIPE_API`, `AI_PROVIDER` (`fake` simulerait Discord, Stripe ou l'IA), `TEST_DATABASE_URL`.

4. **Deploy**. Le site est sur `<SITE>`. La connexion de développement n'existe pas dans un build de production : seule la connexion Discord est proposée.

## 5. Stripe (mode test pour le PFE)

Mode **test** : aucun vrai paiement, carte `4242 4242 4242 4242`. Le mode réel demande de faire vérifier une entreprise par Stripe.

1. **Produits** → « Pipette Pro », prix récurrent mensuel → id `price_…` → `STRIPE_PRICE_PRO_MONTHLY`. **Développeurs → Clés API** → `sk_test_…` → `STRIPE_SECRET_KEY`. **Paramètres → Portail client** : activé, annulation autorisée.
2. **Développeurs → Webhooks → Ajouter une destination** : `<SITE>/api/stripe/webhook`, événements `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Le secret `whsec_…` → `STRIPE_WEBHOOK_SECRET`.
3. Redéployer le site (Vercel → Deployments → ⋯ → **Redeploy**) pour qu'il lise ces variables.

## 6. Vérifier

- [ ] `<SITE>` s'affiche ; « Se connecter avec Discord » mène à `/app/campaigns` avec votre nom.
- [ ] Une campagne créée, un corpus généré par l'IA (une ligne `AiUsage` dans `/admin`).
- [ ] Le lien d'invitation, ouvert en navigation privée avec **un autre** compte Discord : le compte rejoint le serveur commun, le bot lui écrit, « J'accepte de participer » fonctionne, le micro-test arrive dans la minute.
- [ ] Le même lien, « Continuer par email » avec une adresse extérieure à votre compte Resend : le mail de confirmation arrive (pas en indésirable), puis le micro-test dans la minute après l'accord.
- [ ] Les réponses apparaissent dans le tableau de bord et l'onglet Réponses ; l'export CSV s'ouvre.
- [ ] `/app/offre` → « Passer à Pro » avec la carte de test : l'offre passe à Pro.
- [ ] `/admin` visible pour vos ids, 404 pour un autre compte.
- [ ] **24 h plus tard** : Railway → bot → **Deployments** : un seul déploiement actif, aucun redémarrage dans les journaux ; le bot est toujours en ligne.

## Mettre à jour

Merger une PR sur `main` suffit : Vercel et Railway redéploient chacun de leur côté (2 à 3 minutes). Les migrations passent avant le redémarrage du bot.

Les deux services ne se mettent pas à jour exactement en même temps : pendant une minute, l'ancien code peut tourner sur le nouveau schéma, ou l'inverse. Une migration doit donc rester **compatible avec la version précédente** : ajouter une colonne facultative, puis s'en servir dans une PR suivante ; retirer une colonne seulement quand plus aucun code ne la lit.

## Revenir en arrière

- **Site** : Vercel → **Deployments** → déploiement précédent → **Instant Rollback**.
- **Bot** : Railway → **Deployments** → déploiement précédent → **Redeploy**.
- Une migration n'est **pas** annulée par un retour arrière : corriger par une nouvelle migration.

## Sauvegarder la base

Avant une démo ou une migration risquée, une copie complète (avec `DATABASE_PUBLIC_URL`, sans installer Postgres) :

```bash
docker run --rm -e PGURL="<DATABASE_PUBLIC_URL>" -v "$PWD:/out" postgres:17-alpine \
  sh -c 'pg_dump "$PGURL" --format=custom --file=/out/pipette-$(date +%F).dump'
```

Ne jamais lancer `pnpm db:seed` sur la production : il efface les données (il refuse de toute façon de tourner avec `NODE_ENV=production`).

## Coûts

- **Railway** : offre Hobby, 5 $ par mois, qui incluent 5 $ d'usage ; un bot et une petite base restent en général dedans.
- **Vercel** : offre Hobby gratuite, réservée à un usage **non commercial**. Elle convient au PFE ; un service qui encaisse de vrais paiements demande l'offre Pro.
- **Groq** : gratuit (1 000 requêtes par jour, 8 000 tokens par minute).
- **Stripe** en mode test : gratuit.

## Dépannage

| Symptôme                                                   | Cause probable                                                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| « redirect_uri invalide » à la connexion                   | les deux adresses de l'étape 2.1 ne sont pas enregistrées, ou `AUTH_URL` diffère de `<SITE>`           |
| La connexion renvoie « mal configurée »                    | `AUTH_SECRET`, `AUTH_DISCORD_ID` ou `AUTH_DISCORD_SECRET` manquant (journaux Vercel : `[auth][error]`) |
| Un testeur accepte l'invitation, mais rien ne se passe     | permission _Create Instant Invite_ manquante, ou bot absent du serveur commun                          |
| Le bot ne peut pas écrire au testeur                       | messages privés fermés (serveur ou testeur) : le testeur passe « injoignable »                         |
| `Variables d'environnement manquantes` au démarrage du bot | une variable `DISCORD_*` renseignée sans les deux autres                                               |
| `too many clients` dans les journaux                       | `DATABASE_POOL_MAX` absent sur Vercel                                                                  |
| Import refusé pour un gros fichier                         | limite de 4 Mo (Vercel refuse au-delà de 4,5 Mo)                                                       |
