# Installer le projet en local

Ce guide part d'une machine vide et va jusqu'au site et au bot lancés, tests compris. Compte environ 30 minutes, dont 10 pour Discord.

Si une étape ne marche pas comme écrit ici, corrige ce fichier dans ta PR.

## 1. Prérequis

| Outil          | Version | Vérifier                 | Installer                                                                                 |
| -------------- | ------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| Node.js        | 24      | `node -v`                | https://nodejs.org (version LTS 24)                                                       |
| pnpm           | 10      | `pnpm -v`                | `corepack enable` ou, s'il échoue (erreur `EPERM` sous Windows), `npm install -g pnpm@10` |
| Docker Desktop | récent  | `docker compose version` | https://www.docker.com/products/docker-desktop (le lancer avant la suite)                 |
| Git            | récent  | `git --version`          | https://git-scm.com                                                                       |

Sous Windows, lance les commandes dans **PowerShell**, une ligne à la fois : PowerShell 5.1 (celui livré avec Windows) ne comprend pas `&&`. Dans Git Bash, `pnpm` installé par npm n'est parfois pas trouvé (voir [Problèmes courants](#8-problèmes-courants)).

## 2. Installer

```bash
git clone https://github.com/ThibaultR14/PFE-platform-betatesting.git
cd PFE-platform-betatesting
pnpm install                 # génère aussi le client Prisma
cp .env.example .env         # PowerShell : Copy-Item .env.example .env
docker compose up -d --wait  # attend que Postgres soit prêt (port 5433, bases microbeta et microbeta_test)
pnpm db:deploy               # applique les migrations sur la base de dev
pnpm db:seed                 # données de la démo jury (efface et recrée), voir docs/demo.md
```

Le `.env` copié marche tel quel pour la base de données. Le reste (Discord, Stripe…) se remplit plus bas, au fur et à mesure.

**À ce stade, tu peux déjà lancer le site et le bot** sans Discord : passe à l'[étape 6](#6-lancer) pour vérifier, puis reviens ici.

## 3. Créer son bot Discord de test

Chaque développeur a **son propre bot et son propre serveur de test**, pour ne pas recevoir les messages de l'autre.

Une **application** Discord regroupe le bot (un compte piloté par notre code, qui se connecte avec le token), les slash commands (rattachées à l'Application ID) et la connexion OAuth2 du site. Le **serveur** est à part : le bot n'y agit qu'une fois invité (étape 4).

Pour s'y retrouver, on nomme les trois de la même façon :

| Élément     | Nom                                 |
| ----------- | ----------------------------------- |
| Application | `Pipette Dev <ton prénom>`          |
| Bot         | `Pipette Bot <ton prénom>`          |
| Serveur     | `Pipette Serveur Test <ton prénom>` |

1. Va sur https://discord.com/developers/applications → **New Application**. Nom : `Pipette Dev <ton prénom>`.
2. Page **General Information** : copie l'**Application ID** → `DISCORD_APPLICATION_ID`.
3. Onglet **Bot** :
   - **Username** → `Pipette Bot <ton prénom>`, et **Icon** → `docs/brand/bot-avatar.png` (facultatif sur un bot de test), puis **Save Changes** (si le nom est refusé, ajoute un chiffre) ;
   - **Reset Token** → copie le token → `DISCORD_BOT_TOKEN`. Il n'est affiché qu'une fois, et il ne doit **jamais** être commité ni collé dans une issue.
   - Laisse les trois **Privileged Gateway Intents** désactivés : le bot passe par les commandes et les boutons, pas par la lecture des messages.
4. Onglet **OAuth2** (connexion des porteurs au site) :
   - **Client ID** → `AUTH_DISCORD_ID` (c'est le même nombre que l'Application ID) ;
   - **Reset Secret** → `AUTH_DISCORD_SECRET` ;
   - **Redirects** → ajoute `http://localhost:3000/api/auth/callback/discord` (porteurs) **et** `http://localhost:3000/join/callback` (lien d'invitation testeur), puis **Save Changes**.

## 4. Créer son serveur de test et y inviter le bot

1. Dans l'application Discord (pas sur le Developer Portal) : **+** en bas de la colonne des serveurs (ajouter un serveur) → **Créer le mien** → **Pour moi et mes amis**. Nom : `Pipette Serveur Test <ton prénom>`.
2. Active le mode développeur : **Paramètres utilisateur (⚙️) → Avancés → Mode développeur**.
3. Clic droit sur l'icône du serveur → **Copier l'identifiant du serveur** → `DISCORD_HUB_GUILD_ID`.
4. Invite le bot : Developer Portal → **OAuth2 → URL Generator** :
   - scopes `bot` et `applications.commands` (sans ce dernier, `/aide` n'apparaît pas) ;
   - si la liste **Integration Type** est affichée : **Guild Install** ;
   - permissions `View Channels`, `Send Messages`, `Embed Links`, `Read Message History`, `Create Instant Invite` (en français : Voir les salons, Envoyer des messages, Intégrer des liens, Voir les anciens messages, Créer une invitation). La dernière permet au site d'ajouter un testeur au serveur commun quand il accepte une invitation (`guilds.join`) ;
   - ouvre l'URL générée et choisis ton serveur de test. Le bot apparaît dans les membres, hors ligne tant qu'il n'est pas lancé.

## 5. Remplir `.env`

| Variable                                                              | Où la trouver                                                                      | Quand                                                                                                                                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`, `TEST_DATABASE_URL`                                   | déjà bonnes dans `.env.example`                                                    | maintenant                                                                                                                                                        |
| `AUTH_SECRET`                                                         | `openssl rand -base64 32` (ou n'importe quelle chaîne longue et aléatoire)         | avec la connexion (#5)                                                                                                                                            |
| `AUTH_URL`                                                            | déjà bonne (`http://localhost:3000`)                                               | —                                                                                                                                                                 |
| `AUTH_DISCORD_ID`, `AUTH_DISCORD_SECRET`                              | étape 3.4                                                                          | avec la connexion (#5)                                                                                                                                            |
| `DISCORD_BOT_TOKEN`, `DISCORD_APPLICATION_ID`, `DISCORD_HUB_GUILD_ID` | étapes 3 et 4                                                                      | avec la connexion du bot (#22). **Toutes ou aucune** : le bot refuse de démarrer s'il n'en a qu'une partie                                                        |
| `PUBLIC_WEB_URL`                                                      | déjà bonne (`http://localhost:3000`)                                               | facultative : sans elle, les messages du bot n'ont pas de lien de confidentialité                                                                                 |
| `STRIPE_*`                                                            | dashboard Stripe en mode test                                                      | avec les paiements (#18)                                                                                                                                          |
| `GROQ_API_KEY`                                                        | console.groq.com → **API Keys** (gratuit, sans carte bancaire)                     | avec la génération IA (#9). Sans clé : `AI_PROVIDER="fake"` donne un corpus simulé                                                                                |
| `AI_PROVIDER`, `AI_GENERATE_MODEL`                                    | —                                                                                  | facultatives : `groq` (défaut), `gemini`, `anthropic` ou `fake` ; modèle du fournisseur (défaut `openai/gpt-oss-120b` pour Groq)                                  |
| `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`                                 | aistudio.google.com, console Anthropic                                             | facultatives : seulement avec `AI_PROVIDER="gemini"` ou `"anthropic"`                                                                                             |
| `TESTER_LINK_SECRET`                                                  | `openssl rand -base64 32` (32 caractères au moins), la même pour le site et le bot | facultative pour le bot : sans elle, les micro-tests n'ont pas de bouton « Répondre sur le web ». **Obligatoire pour la page `/t/…` du site**                     |
| `RESEND_API_KEY`, `EMAIL_FROM`                                        | resend.com → **API Keys** ; expéditeur d'essai : `onboarding@resend.dev`           | facultatives : sans clé, rien ne part aux testeurs par email (#107), ni d'email de secours (#30). `onboarding@resend.dev` n'écrit qu'à l'adresse du compte Resend |
| `TESTER_EMAIL_SIGNUP`                                                 | —                                                                                  | facultative : `off` masque « Continuer par email » sur la page d'invitation                                                                                       |

Les variables vides sont ignorées tant que la fonctionnalité qui en a besoin n'existe pas.

## 6. Lancer

```bash
pnpm dev     # site + bot, en parallèle (Turborepo)
```

Ce que tu dois voir :

- le site sur http://localhost:3000 : le logo, le nom « Pipette » et son accroche ;
- dans le terminal, le log du bot : `[bot] workers pg-boss démarrés…`. La mention « sans Discord » est normale tant que les variables `DISCORD_*` sont vides.

Une fois les trois variables `DISCORD_*` remplies :

- le log affiche aussi `[bot] Bot connecté en tant que <nom du bot>`, et le bot apparaît en ligne sur ton serveur de test ;
- `/aide` répond, sur le serveur comme en message privé au bot. La réponse n'est visible que par toi. La première fois, la commande peut mettre quelques minutes à apparaître dans Discord (redémarre Discord avec Ctrl+R si besoin) ;
- si le log affiche `Connexion à Discord impossible`, le token ou l'Application ID est faux : refais l'étape 3.

Pour vérifier que le bot reçoit bien les tâches, lance dans un **second terminal** :

```bash
pnpm jobs:send-test
```

Le premier terminal doit afficher `[jobs] send-welcome … : unknownTester` : la tâche est bien reçue, mais le testeur de test n'existe pas. Sans les variables `DISCORD_*`, elle échoue avec `Discord n'est pas configuré`, ce qui est normal.

### Tester l'accueil d'un testeur

Il faut les variables `DISCORD_*`, les données de démo (`pnpm db:seed`) et le bot lancé. Ton compte Discord doit être sur ton serveur de test, avec les messages privés autorisés. Pour trouver ton Discord ID : Paramètres > Avancés > Mode développeur, puis clic droit sur ton profil > Copier l'identifiant.

```bash
pnpm --filter @microbeta/bot welcome:test <ton Discord ID> --reset
```

- Le bot t'envoie en privé le message d'accueil de la campagne de démo, avec le bouton « J'accepte de participer ».
- Au clic, une confirmation s'ajoute au message et le bouton est remplacé par les boutons de base de la campagne (ℹ️ ⏰ 📊 ⏸ 🛑). Dans `pnpm db:studio`, ton testeur (« Testeur manuel ») passe `ACTIVE`, avec un `Assignment` `SCHEDULED`.
- Relancé **sans** `--reset`, le script ne provoque aucun second message (log `notInvited` ou `alreadySent`).

### Tester l'envoi d'un micro-test

Suite du test précédent : après le clic sur « J'accepte », le scheduler (une fois par minute) envoie le micro-test n° 1.

- Dans la minute, le bot t'envoie en privé l'intro du micro-test et sa première question. Le terminal du bot affiche `[jobs] scheduler-tick : 1 micro-test(s) à envoyer, 1 placé(s).` puis `[jobs] send-microtest … : sent`.
- Avec `TESTER_LINK_SECRET` dans `.env`, le message porte un bouton « Répondre sur le web ». Il ouvre la page de secours `/t/…`, où l'on répond à tout le micro-test d'un coup ; les questions déjà répondues dans Discord y sont affichées, en lecture seule.
- Dans `pnpm db:studio` : l'`Assignment` passe `SENT` (avec `sentAt`), et un `OutboundMessage` `MICROTEST` / `SENT` apparaît.
- Redémarre le bot : aucun second message.
- Pour recommencer depuis le début : `welcome:test` avec `--reset` (ses réponses sont supprimées avec ses assignments).

### Tester les réponses dans la conversation

Suite du test précédent. Le micro-test n° 1 de la démo contient une note, un texte libre, un oui/non et un choix unique.

- Réponds aux 4 questions avec les boutons (« ✏️ Répondre » ouvre une fenêtre de saisie pour le texte). À chaque réponse, le message de la question perd ses boutons et affiche « ✅ Ta réponse : … », puis la question suivante arrive dans un nouveau message.
- Après la dernière : « 🎉 Micro-test terminé, merci ! » et « Le prochain arrive dans environ 2 jours », avec les boutons de base de la campagne.
- Si Discord affiche encore un ancien bouton, un nouveau clic donne une réponse visible par toi seul, et rien ne change.
- Dans `pnpm db:studio` : 4 `Answer` (`channel` `DISCORD`, avec `questionSnapshot`), l'`Assignment` n° 1 `COMPLETED`, et un `Assignment` `SCHEDULED` pour le micro-test n° 2, 48 h plus tard.
- Pour recevoir le micro-test n° 2 sans attendre, clique sur ⏭️ _Micro-test suivant_ sous le message de fin, ou tape `/suivant` : il arrive dans les secondes qui suivent, et le bouton disparaît du message. Sa première question est un choix multiple (menu de sélection).

### Tester les boutons de base et les commandes

Suite des tests précédents (testeur `ACTIVE` sur la campagne de démo). Les boutons sont sous le message d'accueil, sous chaque message de fin de micro-test, et dans la réponse à `/aide`.

- ℹ️ _Qui es-tu ?_, ⏰ _Jusqu'à quand ?_ et 📊 _Où j'en suis ?_ répondent en message visible par toi seul, avec les données de la campagne de démo : porteur, description, date limite (affichée dans ton fuseau horaire), micro-tests terminés, prochain envoi.
- ⏸ _Pause_ : le bouton devient ▶️ _Reprendre_ et une confirmation s'affiche. Dans `db:studio`, le testeur passe `PAUSED`. Avance le `scheduledAt` du prochain `Assignment` : rien ne part. ▶️ _Reprendre_ : il part dans la minute.
- `/aide` affiche l'aide et les boutons de la campagne ; `/pause` et `/reprendre` agissent tout de suite.
- `/suivant` : après un micro-test terminé, le suivant arrive tout de suite ; pendant un micro-test, il demande de le finir ; en pause, il explique pourquoi rien ne part.
- 🛑 _Stop_ demande une confirmation ; « Oui, quitter la campagne » passe le testeur `OPTED_OUT`, et plus rien ne part (le terminal du bot n'affiche plus de `send-microtest` pour lui). `/stop` désinscrit sans confirmation. `welcome:test --reset` remet le testeur au départ.
- Plusieurs campagnes : crée un second testeur à ton Discord ID sur une autre campagne lancée (`db:studio`, avec `consentAt` et le statut `ACTIVE`). `/aide`, `/suivant`, `/pause`, `/reprendre` et `/stop` proposent alors un menu pour choisir la campagne.

Autres commandes utiles : `pnpm db:studio` (parcourir la base dans le navigateur), `pnpm --filter @microbeta/web dev` (le site seul).

### Tester une question au porteur

Suite des tests précédents (testeur `ACTIVE` sur la campagne de démo), avec le site lancé (`pnpm dev` lance le site et le bot).

- ❓ _Poser une question_ (dans le panneau) ouvre une fenêtre de saisie. Envoie une question : une confirmation visible par toi seul la rappelle.
- Sur le site, connecte-toi comme porteur de la campagne de démo (ton compte si `DEMO_OWNER_DISCORD_ID` est le tien, sinon la connexion de développement, « Léa (porteuse démo) ») : la question est dans la boîte de réception (`/app/inbox`). Réponds-y.
- Dans les secondes qui suivent, le bot t'envoie en privé « 💬 … a répondu à ta question », avec ta question et la réponse. Le terminal du bot affiche `[jobs] reply … : sent`. Dans `db:studio`, la `TesterQuestion` a un `replySentAt`, et un `OutboundMessage` `REPLY` / `SENT` apparaît.
- Redémarre le bot : pas de second message.
- `/question` ouvre directement la fenêtre (ou le menu, si tu participes à plusieurs campagnes).
- Après 🛑 _Stop_, ❓ refuse la question, et la réponse du porteur à une question plus ancienne ne part pas (`[jobs] reply … : notContactable`).

### Se connecter sans Discord (connexion de développement)

Il suffit de `AUTH_SECRET` dans `.env` et des données de démo (`pnpm db:seed`). Sous `pnpm dev` seulement, la page `/connexion` (lien « Connexion de développement » sur l'accueil) liste les porteurs de la base locale : un clic connecte sous leur identité, sans Discord.

- « Se connecter en tant que Léa (porteuse démo) » donne la campagne de démo, avec ses testeurs, ses réponses et des questions dans la boîte de réception.
- Cette connexion n'existe pas dans un build de production (`pnpm build`, Vercel) : le test E2E `dev-login.spec.ts` le vérifie en CI.

### Tester la connexion porteur

Il faut `AUTH_SECRET`, `AUTH_DISCORD_ID` et `AUTH_DISCORD_SECRET` dans `.env`, et le redirect `http://localhost:3000/api/auth/callback/discord` de l'étape 3.4. Le site lit le `.env` de la racine (chargé par `apps/web/next.config.ts`).

- http://localhost:3000/app renvoie vers `/connexion`. « Se connecter avec Discord » ouvre la page d'autorisation de Discord, puis revient sur `/app/campaigns` avec ton nom et ton avatar dans l'en-tête.
- Dans `pnpm db:studio`, un `User` avec ton `discordId`. Une nouvelle connexion met à jour son nom et son avatar, sans créer de doublon.
- « Se déconnecter » ramène sur l'accueil. `/app` renvoie de nouveau vers `/connexion`.
- Si Discord affiche « redirect_uri invalide », le redirect de l'étape 3.4 manque ou n'a pas été enregistré (**Save Changes**).

### Tester le lien d'invitation testeur

Il faut, en plus de la connexion porteur : le redirect `http://localhost:3000/join/callback` (étape 3.4), `DISCORD_BOT_TOKEN` et `DISCORD_HUB_GUILD_ID` dans `.env` (le site ajoute le testeur au serveur commun), et le bot lancé (`pnpm dev`) pour le message d'accueil.

- Lance une campagne qui a au moins un micro-test, puis copie son lien dans l'onglet **Réglages**.
- Ouvre-le dans une fenêtre privée, avec un **autre** compte Discord que le porteur : « Continuer avec Discord », puis « J'accepte et je participe ».
- Le compte rejoint ton serveur de test, et le bot lui écrit en privé. Dans `pnpm db:studio`, un `Tester` en `INVITED`, sans `consentAt` (il passe `ACTIVE` au clic sur « J'accepte de participer » dans Discord).
- Sans Discord, `DISCORD_API="fake"` simule la connexion et l'ajout au serveur (comme les tests E2E).

### Tester un testeur par email (sans Discord)

Il faut `RESEND_API_KEY`, `EMAIL_FROM`, `PUBLIC_WEB_URL` et `TESTER_LINK_SECRET`. Sans domaine vérifié, inscris-toi avec **l'adresse de ton compte Resend** : les autres sont refusées (403, visible dans `/admin`).

1. Lance `pnpm dev`, ouvre le lien d'invitation d'une campagne lancée (onglet Réglages), remplis « Par email ».
2. Le mail de confirmation arrive en quelques secondes. « Confirmer ma participation » → « J'accepte de participer ».
3. Le premier micro-test arrive par mail dans la minute. « Commencer maintenant » l'ouvre sans attendre, et sans mail.
4. Sous chaque mail : pause, reprendre, question, stop. Vérifie qu'ouvrir le lien ne change rien avant le clic sur le bouton.
5. Relance : dans `pnpm db:studio`, recule `sentAt` de l'assignment de plus de 24 h (ou clique « Relancer maintenant » dans le tableau de bord).

Les variables `DISCORD_*` peuvent rester vides : le bot ne sert alors que les testeurs par email.

### Tester le serveur du porteur (`/annonce-campagne`)

Il faut le bot lancé (`pnpm dev`) et une campagne lancée dont le porteur a **ton** compte Discord : connecte-toi au site avec Discord, ou mets ton id dans `DEMO_OWNER_DISCORD_ID` avant `pnpm db:seed` (la campagne de démo de « Léa » ne marche pas : son id Discord est inventé).

- Onglet **Réglages** de la campagne → « Ajouter Pipette à mon serveur ». N'importe quel serveur où tu peux gérer le serveur convient, ton serveur de test compris (le bot y est déjà).
- Dans un salon de ce serveur : `/annonce-campagne`. Le bot publie l'annonce avec le bouton « Participer ». Plusieurs campagnes lancées : un menu demande laquelle. Rechargé, l'onglet Réglages affiche « Annonce publiée » et le lien vers le salon (`discordGuildId`, `announceChannelId` dans `pnpm db:studio`).
- Clic sur « Participer » (un autre compte, ou le tien) : réponse visible de toi seul, puis le message privé d'accueil. Dans `pnpm db:studio`, un `Tester` `GUILD` en `INVITED`. Un second clic ne crée rien de plus.
- Avec un compte qui ne peut pas gérer le serveur, la commande n'apparaît pas. Si un admin l'ouvre à tous (Paramètres du serveur → Intégrations), le bot refuse quand même.
- La commande n'apparaît pas du tout : relance le bot, qui enregistre la liste des commandes au démarrage.

### Tester le paiement Stripe (mode test)

Sans compte Stripe, `STRIPE_API="fake"` simule Checkout et le portail (comme les tests E2E). Pour le vrai parcours, en **mode test** :

1. Dashboard Stripe (mode test) → **Produits** → un produit « Pipette Pro », prix récurrent mensuel → copier son id `price_…` dans `STRIPE_PRICE_PRO_MONTHLY`. **Développeurs → Clés API** → `sk_test_…` dans `STRIPE_SECRET_KEY`. **Paramètres → Portail client** : l'activer (annulation autorisée).
2. [Stripe CLI](https://docs.stripe.com/stripe-cli) : `stripe login`, puis `stripe listen --forward-to localhost:3000/api/stripe/webhook`. Copier le `whsec_…` affiché dans `STRIPE_WEBHOOK_SECRET`, puis relancer le site.
3. `/app/offre` → « Passer à Pro » → carte de test `4242 4242 4242 4242`, date future, CVC quelconque. Retour sur la page : l'offre passe à **Pro** dès que le webhook arrive (quelques secondes ; `pnpm db:studio` : `plan = PRO`, `stripeSubscriptionId` rempli).
4. « Gérer mon abonnement » → annuler l'abonnement **immédiatement** (`customer.subscription.deleted`) : l'offre repasse à **Gratuit**. Une annulation « à la fin de la période » garde Pro jusqu'à cette date, c'est normal.
5. Rejeu : `stripe events resend <evt_…>` sur un événement déjà reçu : rien ne change.

### Tester la génération du corpus par l'IA

Avec `GROQ_API_KEY` dans `.env` (ou `AI_PROVIDER="fake"` pour un corpus simulé, sans réseau) :

- crée une campagne, ouvre son onglet **Corpus** (vide) et clique sur « Générer avec l'IA », puis « Générer le corpus » ;
- en moins d'une minute, un brouillon de 2 à 6 micro-tests apparaît, chacun avec 3 à 5 questions, modifiables dans l'éditeur ;
- dans `pnpm db:studio`, une ligne `AiUsage` par appel (`kind` `GENERATE`, modèle, tokens, coût). Une génération qui a dû refaire une tentative en a deux ;
- coût : 0 $ avec l'offre gratuite de Groq (limite : 1 000 requêtes par jour, 8 000 tokens par minute). Deux générations d'affilée peuvent dépasser la limite par minute : attendre une minute.

### Tester l'import d'un plan de test

Même configuration que la génération. Onglet **Corpus** (vide) → « Importer un fichier » : dépose un `.xlsx`, `.csv`, `.docx`, `.pdf` ou `.txt` (4 Mo au plus), une ligne ou un paragraphe par question idéalement.

- l'IA reprend les tâches et les questions du document et les range en micro-tests, modifiables ensuite ; une ligne `AiUsage` `GENERATE` par appel ;
- le fichier n'est pas conservé (lu en mémoire) ; au-delà de 15 000 caractères de texte, seul le début est lu et un message le signale ;
- avec `AI_PROVIDER="fake"`, chaque ligne du document devient une question, par groupes de 3 à 5.

### Tester la page admin

Mets ton id Discord dans `ADMIN_DISCORD_IDS` (`.env`), puis connecte-toi : un lien **Admin** apparaît dans l'en-tête de l'espace porteur. Après `pnpm db:seed`, `/admin` montre 0,1127 $US de coût IA (les 3 lignes `AiUsage` de démo) et 1 envoi échoué. Sans ton id dans la liste, `/admin` répond 404.

### Lancer et arrêter le bot

Postgres doit tourner (`docker compose up -d --wait`).

| Besoin                                            | Commande                             |
| ------------------------------------------------- | ------------------------------------ |
| Bot seul, redémarré à chaque modification du code | `pnpm --filter @microbeta/bot dev`   |
| Site et bot ensemble                              | `pnpm dev`                           |
| Bot seul, sans redémarrage automatique            | `pnpm --filter @microbeta/bot start` |
| Arrêter                                           | **Ctrl+C** dans son terminal         |

Ctrl+C affiche `[bot] SIGINT reçu, arrêt en cours…` : le bot se déconnecte de Discord, puis arrête pg-boss. S'il bloque plus de 15 s, il sort tout seul. Ne lance qu'un bot à la fois : deux process avec le même token répondraient tous les deux aux commandes.

## 7. Tester

```bash
pnpm test            # tests unitaires (sans BDD)
pnpm test:int        # tests d'intégration, sur microbeta_test (vidée à chaque run)
pnpm --filter @microbeta/web exec playwright install chromium   # une seule fois (Linux : ajouter --with-deps)
pnpm test:e2e        # tests de bout en bout du site (Playwright, lance next dev sur le port 3100)
pnpm lint
pnpm format:check
pnpm typecheck
```

La CI lance exactement ces commandes sur chaque PR.

**Tests E2E et base de données** : Postgres doit tourner, et `pnpm test:int` doit avoir été lancé au moins une fois (il applique les migrations sur `microbeta_test`). Le serveur E2E utilise `TEST_DATABASE_URL` et son propre `AUTH_SECRET` : les tests créent un porteur dans la base de test et posent un cookie de session signé (fixture `owner` de `apps/web/e2e/support/fixtures.ts`), sans passer par Discord. Il tourne sur le port **3100** pour ne jamais réutiliser ton `pnpm dev` sur 3000 (autre base, autre secret).

## 8. Problèmes courants

- **`port is already allocated` sur 5433**, ou Prisma qui ne se connecte pas : un autre Postgres utilise le port. Arrête-le, ou change le port côté hôte dans `docker-compose.yml` **et** dans les deux URL du `.env`.
- **`database "microbeta_test" does not exist`** : ton volume Docker date d'avant l'ajout de la base de test. Recrée-le (ça efface la base de dev) en lançant, une par une : `docker compose down -v`, `docker compose up -d --wait`, `pnpm db:deploy`, `pnpm db:seed`.
- **`Variables d'environnement manquantes : DATABASE_URL`** : le fichier `.env` n'existe pas à la racine. Refais `cp .env.example .env`.
- **`pnpm` introuvable dans Git Bash** (Windows) : utilise PowerShell, ou `cmd //c "pnpm <commande>"`.
- **`pnpm test:e2e` : `Executable doesn't exist`** : Chromium n'est pas installé, lance la commande `playwright install chromium` de l'étape 7.
- **Le port 3100 est déjà pris** : `pnpm test:e2e` réutilise le serveur déjà lancé sur ce port s'il répond. Pour un autre port : `E2E_PORT=3200 pnpm test:e2e` (PowerShell : `$env:E2E_PORT=3200; pnpm test:e2e`).
- **`pnpm test:e2e` : « Les tests E2E ont besoin de TEST_DATABASE_URL »** : la variable manque dans `.env`, ou vise une base dont le nom ne contient pas « test ».
