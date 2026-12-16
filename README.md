# Pipette

Pipette aide un créateur d'application à faire tester son produit par ses propres testeurs.

Un long questionnaire décourage les testeurs. Avec Pipette, ils reçoivent des tests de 5 minutes, un par un, sur Discord ou par email.

1. **Vous décrivez votre produit** sur le site. Une IA propose un plan de test, découpé en micro-tests de quelques questions. Vous le relisez et vous le modifiez.
2. **Vous invitez vos testeurs** avec un lien. Chacun choisit Discord ou l'email, puis donne son accord.
3. **Le bot envoie les micro-tests** au rythme que vous avez réglé et relance les testeurs qui oublient de répondre.
4. **Vous lisez les réponses** sur le site : progression de chaque testeur, graphiques, questions reçues, export CSV.

Nous développons Pipette pour notre projet de fin d'études.

## Sommaire

- [Démarrage rapide](#démarrage-rapide)
- [Configurer le fichier `.env`](#configurer-le-fichier-env)
  - [Discord](#discord)
  - [Emails avec Resend](#emails-avec-resend)
  - [Intelligence artificielle](#intelligence-artificielle)
  - [Paiement avec Stripe](#paiement-avec-stripe)
  - [Page admin](#page-admin)
- [Commandes](#commandes)
- [Problèmes courants](#problèmes-courants)
- [Organisation du code](#organisation-du-code)

## Démarrage rapide

Cette première partie lance le site avec des données de démo. Vous n'avez besoin d'aucun compte externe.

### 1. Installer les outils

| Outil                                                             | Version | Vérifier l'installation  |
| ----------------------------------------------------------------- | ------- | ------------------------ |
| [Git](https://git-scm.com)                                        | récente | `git --version`          |
| [Node.js](https://nodejs.org)                                     | 24      | `node -v`                |
| pnpm (`npm install -g pnpm@10`)                                   | 10      | `pnpm -v`                |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | récente | `docker compose version` |

Ouvrez Docker Desktop avant de continuer : la base de données tourne dedans. Sous Windows, tapez les commandes dans PowerShell.

### 2. Télécharger le projet

```bash
git clone https://github.com/ThibaultR14/PFE-platform-betatesting.git
cd PFE-platform-betatesting
pnpm install
```

### 3. Créer le fichier `.env`

```bash
cp .env.example .env
```

Le fichier `.env` contient vos réglages et vos clés secrètes. Git l'ignore : ne le partagez pas et ne le commitez pas.

Deux champs attendent une valeur secrète, `AUTH_SECRET` et `TESTER_LINK_SECRET`. Lancez cette commande deux fois, et collez un résultat différent dans chacun :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

```dotenv
AUTH_SECRET="premier résultat"
TESTER_LINK_SECRET="second résultat"
```

### 4. Préparer la base de données

```bash
docker compose up -d --wait   # démarre la base de données
pnpm db:deploy                # crée les tables
pnpm db:seed                  # ajoute les données de démo
```

### 5. Lancer Pipette

```bash
pnpm dev
```

Ouvrez http://localhost:3000, cliquez sur **Connexion de développement**, puis choisissez **Léa (porteuse démo)**. Vous arrivez sur une campagne déjà commencée, avec des testeurs et des réponses.

Le terminal affiche `sans Discord` tant que vous n'avez pas configuré le bot. Pour arrêter le site et le bot, appuyez sur `Ctrl+C`.

## Configurer le fichier `.env`

Ajoutez les services dont vous avez besoin, dans l'ordre que vous voulez.

| Pour…                                          | Champs à remplir                                                                                                | Guide                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Vous connecter avec Discord et utiliser le bot | `AUTH_DISCORD_ID`, `AUTH_DISCORD_SECRET`, `DISCORD_APPLICATION_ID`, `DISCORD_BOT_TOKEN`, `DISCORD_HUB_GUILD_ID` | [Discord](#discord)              |
| Envoyer les micro-tests par email              | `RESEND_API_KEY`, `EMAIL_FROM`                                                                                  | [Resend](#emails-avec-resend)    |
| Générer un plan de test avec l'IA              | `GROQ_API_KEY`                                                                                                  | [IA](#intelligence-artificielle) |
| Essayer l'abonnement Pro                       | `STRIPE_SECRET_KEY`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_WEBHOOK_SECRET`                                        | [Stripe](#paiement-avec-stripe)  |
| Ouvrir la page admin                           | `ADMIN_DISCORD_IDS`                                                                                             | [Page admin](#page-admin)        |

`DATABASE_URL`, `TEST_DATABASE_URL`, `AUTH_URL` et `PUBLIC_WEB_URL` ont déjà la bonne valeur pour un usage local.

**Après chaque modification du `.env`, arrêtez `pnpm dev` avec `Ctrl+C` et relancez-le.**

### Discord

Vous allez créer une application Discord, qui contient le bot et la connexion au site, puis un serveur de test pour l'accueillir.

**Créer l'application et le bot**

1. Sur le [portail développeur Discord](https://discord.com/developers/applications), cliquez sur **New Application** et donnez-lui un nom.
2. Dans **General Information**, copiez l'**Application ID**. Collez-le dans `DISCORD_APPLICATION_ID` et dans `AUTH_DISCORD_ID` : les deux champs ont la même valeur.
3. Dans **Bot**, cliquez sur **Reset Token** et copiez le token dans `DISCORD_BOT_TOKEN`. Discord ne l'affiche qu'une fois. Laissez les trois **Privileged Gateway Intents** désactivés.
4. Dans **OAuth2**, cliquez sur **Reset Secret** et copiez le résultat dans `AUTH_DISCORD_SECRET`.
5. Toujours dans **OAuth2**, ajoutez ces deux adresses sous **Redirects**, puis cliquez sur **Save Changes** :
   - `http://localhost:3000/api/auth/callback/discord`
   - `http://localhost:3000/join/callback`

**Créer le serveur de test et inviter le bot**

1. Dans l'application Discord, créez un serveur avec le bouton **+**.
2. Activez **Paramètres utilisateur → Avancés → Mode développeur**.
3. Faites un clic droit sur l'icône du serveur, puis **Copier l'identifiant du serveur**. Collez-le dans `DISCORD_HUB_GUILD_ID`.
4. Sur le portail développeur, ouvrez **OAuth2 → URL Generator** et cochez :
   - les scopes `bot` et `applications.commands` ;
   - les permissions `View Channels`, `Send Messages`, `Embed Links`, `Read Message History` et `Create Instant Invite`.
5. Ouvrez l'adresse générée en bas de la page et choisissez votre serveur.

Relancez `pnpm dev`. Le terminal affiche `Bot connecté en tant que…` et le bot passe en ligne sur votre serveur. Tapez `/aide` pour vérifier qu'il répond.

> Remplissez `DISCORD_APPLICATION_ID`, `DISCORD_BOT_TOKEN` et `DISCORD_HUB_GUILD_ID` ensemble. S'il en manque un, le bot refuse de démarrer.

### Emails avec Resend

Pipette passe par [Resend](https://resend.com) pour écrire aux testeurs qui n'utilisent pas Discord. L'offre gratuite permet 100 emails par jour et 3 000 par mois.

**Créer la clé API**

1. Créez un compte sur [resend.com](https://resend.com). Retenez l'adresse utilisée : vous en aurez besoin pour vos essais.
2. Dans le menu **API Keys**, cliquez sur **Create API Key**.
3. Donnez-lui un nom, par exemple `pipette-local`, et choisissez la permission **Sending access**.
4. Copiez la clé, qui commence par `re_`. Resend ne l'affiche qu'une fois.

**Remplir le `.env`**

```dotenv
RESEND_API_KEY="re_votre_cle"
EMAIL_FROM="Pipette <onboarding@resend.dev>"
```

`EMAIL_FROM` est l'expéditeur que vos testeurs voient : un nom, puis une adresse entre chevrons. `onboarding@resend.dev` est l'adresse d'essai de Resend.

> Avec cette adresse d'essai, Resend accepte un seul destinataire : l'adresse de votre compte Resend. Il refuse les autres avec une erreur 403.

**Vérifier que les emails partent**

1. Relancez `pnpm dev`.
2. Sur le site, ouvrez une campagne lancée, puis son onglet **Réglages**. Copiez le lien d'invitation et ouvrez-le.
3. Sous **Par email**, entrez un nom et l'adresse de votre compte Resend.
4. Ouvrez l'email de confirmation et acceptez de participer. Le premier micro-test arrive dans la minute.

**Écrire à tous vos testeurs**

Il vous faut un nom de domaine à vous. Un sous-domaine gratuit comme `….vercel.app` ne convient pas, car vous ne pouvez pas modifier ses réglages DNS.

1. Dans Resend, ouvrez **Domains**, puis **Add Domain**, et entrez votre domaine.
2. Copiez les enregistrements DNS affichés par Resend (SPF et DKIM) chez le fournisseur de votre domaine.
3. Attendez que Resend affiche le domaine comme vérifié.
4. Changez l'expéditeur :

   ```dotenv
   EMAIL_FROM="Pipette <bot@votre-domaine.fr>"
   ```

Pour ne proposer que Discord aux testeurs en attendant, mettez `TESTER_EMAIL_SIGNUP="off"`.

### Intelligence artificielle

Pipette utilise Groq, qui a une offre gratuite sans carte bancaire.

1. Créez un compte sur [console.groq.com](https://console.groq.com).
2. Dans **API Keys**, créez une clé et copiez-la :

   ```dotenv
   GROQ_API_KEY="votre_cle"
   ```

Laissez `AI_PROVIDER` et `AI_GENERATE_MODEL` vides. Sans clé, mettez `AI_PROVIDER="fake"` : le site crée un faux plan de test, pratique pour essayer l'interface.

Pour utiliser Gemini ou Claude, mettez `AI_PROVIDER="gemini"` avec `GEMINI_API_KEY`, ou `AI_PROVIDER="anthropic"` avec `ANTHROPIC_API_KEY`.

### Paiement avec Stripe

Pour parcourir les écrans sans compte Stripe, mettez `STRIPE_API="fake"`.

Pour essayer le vrai parcours, restez en **mode test** : Stripe ne débite aucune carte.

1. Dans Stripe, créez un produit avec un prix mensuel. Copiez l'identifiant du prix (`price_…`) dans `STRIPE_PRICE_PRO_MONTHLY`.
2. Copiez la clé secrète de test (`sk_test_…`) dans `STRIPE_SECRET_KEY`.
3. Activez le portail client dans les paramètres de Stripe.
4. Installez la [Stripe CLI](https://docs.stripe.com/stripe-cli), puis lancez dans un second terminal :

   ```bash
   stripe login
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

5. Copiez la valeur `whsec_…` affichée dans `STRIPE_WEBHOOK_SECRET`.

Relancez `pnpm dev` et laissez `stripe listen` ouvert. Sur la page **Mon offre**, payez avec la carte `4242 4242 4242 4242`, une date future et un code quelconque.

### Page admin

La page `/admin` affiche les coûts de l'IA et les envois en échec. Pour y accéder :

1. Dans Discord, avec le mode développeur activé, faites un clic droit sur votre profil, puis **Copier l'identifiant**.
2. Collez-le dans `ADMIN_DISCORD_IDS`. Séparez plusieurs identifiants par des virgules.
3. Connectez-vous au site avec ce compte Discord.

Pour que la campagne de démo appartienne aussi à votre compte, collez le même identifiant dans `DEMO_OWNER_DISCORD_ID`, puis relancez `pnpm db:seed`. Cette commande vide toute la base, vos campagnes comprises.

## Commandes

Lancez-les à la racine du projet.

### Au quotidien

| Commande                           | Effet                                                               |
| ---------------------------------- | ------------------------------------------------------------------- |
| `docker compose up -d --wait`      | Démarre la base de données                                          |
| `pnpm dev`                         | Lance le site et le bot                                             |
| `pnpm --filter @microbeta/web dev` | Lance le site seul                                                  |
| `pnpm --filter @microbeta/bot dev` | Lance le bot seul                                                   |
| `pnpm db:studio`                   | Ouvre la base de données dans le navigateur                         |
| `docker compose stop`              | Arrête la base de données et conserve son contenu                   |
| `pnpm db:seed`                     | ⚠️ Vide toute la base, vos campagnes comprises, puis recrée la démo |

Après un `git pull`, mettez à jour les bibliothèques et la base :

```bash
pnpm install
pnpm db:deploy
```

### Tests et qualité du code

| Commande            | Effet                                                         |
| ------------------- | ------------------------------------------------------------- |
| `pnpm test`         | Tests unitaires, sans base de données                         |
| `pnpm test:int`     | Tests d'intégration, sur une base séparée vidée à chaque fois |
| `pnpm test:e2e`     | Tests du site dans un navigateur                              |
| `pnpm lint`         | Cherche les erreurs dans le code                              |
| `pnpm format:check` | Vérifie la mise en forme                                      |
| `pnpm typecheck`    | Vérifie les types TypeScript                                  |

Démarrez la base de données avant `test:int` et `test:e2e`. Avant votre premier `test:e2e`, lancez `pnpm test:int` et installez le navigateur de test :

```bash
pnpm --filter @microbeta/web exec playwright install chromium
```

Sous Linux, ajoutez `--with-deps` avant `chromium`.

## Problèmes courants

| Problème                                     | Solution                                                                                                                    |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `Variables d'environnement manquantes`       | Le message cite les champs vides. Remplissez-les dans le `.env` à la racine, puis relancez `pnpm dev`.                      |
| `port is already allocated` sur le port 5433 | Un autre programme occupe ce port. Arrêtez-le, ou changez le port dans `docker-compose.yml` et dans les deux URL du `.env`. |
| `Connexion à Discord impossible`             | Vérifiez `DISCORD_BOT_TOKEN` et `DISCORD_APPLICATION_ID`.                                                                   |
| Discord affiche « redirect_uri invalide »    | Ajoutez les deux adresses **Redirects** de la partie [Discord](#discord) et enregistrez.                                    |
| `/aide` n'apparaît pas dans Discord          | Attendez quelques minutes, puis rechargez Discord avec `Ctrl+R`.                                                            |
| Un testeur ne reçoit pas d'email             | Regardez les envois en échec dans `/admin`. Une erreur 403 signale un domaine absent ou non vérifié dans Resend.            |
| `Cannot find module`                         | Lancez `pnpm install`.                                                                                                      |

## Organisation du code

| Dossier         | Contenu                                                              |
| --------------- | -------------------------------------------------------------------- |
| `apps/web`      | Le site (Next.js)                                                    |
| `apps/bot`      | Le bot Discord, l'envoi des emails et les relances                   |
| `packages/core` | Les règles métier : rythme, relances, quotas                         |
| `packages/db`   | Le schéma de la base PostgreSQL, les migrations, les données de démo |
| `packages/jobs` | Les tâches que le site confie au bot                                 |
| `packages/ai`   | Les appels à l'IA                                                    |
| `packages/i18n` | Les textes affichés, en français                                     |

Pour aller plus loin :

- [docs/SPEC.md](docs/SPEC.md) : les fonctionnalités prévues
- [docs/architecture.md](docs/architecture.md) : le fonctionnement technique
- [docs/dev-setup.md](docs/dev-setup.md) : l'installation détaillée et les parcours de test manuels
- [docs/deploy.md](docs/deploy.md) : la mise en ligne avec Vercel et Railway
- [docs/decisions.md](docs/decisions.md) : les choix techniques et leurs raisons
