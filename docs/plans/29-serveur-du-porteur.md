# Plan — #29 B8 · Mode « bot sur le serveur du porteur »

## Objectif

Deuxième voie de recrutement de la SPEC : le porteur ajoute Pipette à **son** serveur Discord, tape `/annonce-campagne` dans un salon, et le bot y publie une annonce avec un bouton **« Participer »**. Un clic crée le `Tester` (source `GUILD`, `INVITED`) et lance `send-welcome` : la suite (accord, micro-tests) est celle du lien d'invitation.

Critères de l'issue :

- un membre qui ne clique pas ne reçoit jamais de message privé ;
- la commande est refusée à un membre qui ne peut pas gérer le serveur.

## État de départ

- Le schéma a déjà tout : `Campaign.discordGuildId`, `Campaign.announceChannelId`, `TesterSource.GUILD`. **Pas de migration**, donc pas de PR de schéma.
- `send-welcome` et le bouton « J'accepte de participer » ne dépendent pas de la voie d'arrivée.
- L'inscription par lien (`apps/web/src/server/invitation.ts`) crée le testeur dans une transaction qui verrouille la campagne et revérifie la limite de testeurs de l'offre. Le compteur (`testerCount`) est dans `apps/web/src/server/quota.ts` : le bot ne peut pas l'importer.
- Commandes globales, intent `Guilds` seul, contextes `Guild` et `BotDM`.

## Choix

### 1. Le serveur est enregistré par le bot, à l'annonce

Le site affiche un simple lien d'ajout du bot (`https://discord.com/oauth2/authorize?client_id=…&scope=bot+applications.commands&permissions=0`), sans `redirect_uri`. C'est `/annonce-campagne` qui enregistre `discordGuildId` et `announceChannelId`, à partir de l'interaction.

- L'interaction est signée par Discord : le serveur et le salon sont sûrs, et la personne qui tape la commande aussi.
- Rien à déclarer de plus sur le Developer Portal (pas de nouveau redirect).

Écarté : récupérer `guild_id` au retour de l'OAuth du bot. Il faut un redirect de plus, un `state` lié à la campagne, et échanger le `code` (le `guild_id` de l'URL peut être falsifié). Il faudrait quand même taper une commande pour choisir le salon.

### 2. `/annonce-campagne` : porteur de la campagne **et** droit « Gérer le serveur »

- Déclarée en contexte `Guild` seul, avec `default_member_permissions = ManageGuild` : Discord la cache aux autres membres.
- **Revérifiée à l'exécution**, parce qu'un admin peut ouvrir la commande à tous dans les réglages d'intégration du serveur. Refus, en éphémère :
  - pas sur un serveur ;
  - le bot n'est pas membre du serveur (installé sans le scope `bot`) : il ne pourrait écrire à personne ;
  - pas le droit « Gérer le serveur » (`memberPermissions`) ;
  - aucune campagne `ACTIVE` dont le porteur a ce compte Discord (`User.discordId`).
- **Pourquoi le porteur** : le code d'invitation circule chez les testeurs. Sans ce contrôle, n'importe quel admin d'un serveur où se trouve Pipette pourrait annoncer la campagne d'un autre.
- Une campagne : l'annonce part tout de suite. Plusieurs : un menu éphémère (`announce`) demande laquelle, et tout est revérifié au choix.
- Enregistrement : `updateMany` conditionnel (`id`, `status = ACTIVE`, porteur = ce compte Discord) qui écrit le serveur et le salon. `count = 0` : refus. Une nouvelle annonce, sur ce serveur ou un autre, remplace les valeurs. Les anciens boutons restent valables : c'est le porteur qui les a publiés.
- **L'annonce est la réponse publique à l'interaction** (ou un `followUp` public après le menu). Les réponses aux interactions passent par un webhook : le bot n'a besoin d'aucune permission dans le salon. Le lien d'ajout demande donc `permissions=0`.
- `allowedMentions: { parse: [] }` : un `@everyone` dans la description du produit ne notifie personne.

### 3. L'annonce

Tutoiement, comme tout le bot. Le porteur et la campagne, la description coupée à 500 caractères (citation), la durée (`core.durationSummary`), la date limite en horodatage Discord, le lien du produit et celui de la confidentialité, puis l'explication : un clic, le bot écrit en privé, rien n'est envoyé sans accord. Bouton « Participer » (`participate:<campaignId>`).

### 4. Clic sur « Participer »

`participate` (`apps/bot/src/announce/participate.ts`), même règles que `acceptInvitation` :

- campagne disparue → `unknownCampaign` ; pas `ACTIVE` → `closed` (message selon le statut) ;
- déjà testeur : `OPTED_OUT` → pas de réinscription ; `INVITED` → `send-welcome` relancée (sans doublon : la tâche ne renvoie rien si l'accueil est parti), utile si ses messages privés étaient fermés ; sinon → « tu participes déjà » ;
- campagne complète → `full` ;
- sinon `Tester` `GUILD` en `INVITED` (pseudo = nom affiché Discord), puis `send-welcome`.

Réponses éphémères. Celle d'une inscription dit de regarder ses messages privés, et, si rien n'arrive, d'autoriser les messages privés des membres du serveur puis de recliquer.

Un membre qui ne clique pas n'a pas de `Tester` : ni le scheduler ni aucune tâche ne peut lui écrire.

### 5. Création partagée du testeur : `registerTester` dans `@microbeta/db`

Comme `planNextAssignment` : verrou `FOR UPDATE` sur la campagne, offre du porteur relue, testeurs comptés (désinscrits exclus, `core.UNCOUNTED_TESTER_STATUS`), `core.canAdd`, création. Contrainte unique (double clic) → `exists`. `acceptInvitation` (site) l'utilise aussi : une seule règle de limite pour les deux voies. Le contrôle sans verrou du site, avant l'ajout au serveur commun, ne change pas.

### 6. Interactions : contexte du serveur et réponse publique

- `CommandInteraction` et `BaseComponentInteraction` gagnent `guildId`, `channelId`, `memberPermissions`, `inCachedGuild()` et `user.displayName`, toutes présentes sur les interactions discord.js. Les fausses interactions des tests ont des valeurs par défaut.
- `reply` / `followUp` acceptent aussi une `PublicReply` (contenu, composants, `allowedMentions` vide).

### 7. Site : onglet Réglages

Section « Recruter sur votre serveur Discord », sous le lien d'invitation :

- deux étapes : « Ajouter Pipette à mon serveur » (lien externe, `AUTH_DISCORD_ID`, le même nombre que l'Application ID ; lien masqué sans la variable) puis taper `/annonce-campagne` dans le salon choisi (droit « Gérer le serveur ») ;
- état : « Annonce publiée » avec un lien vers le salon (`https://discord.com/channels/<serveur>/<salon>`), ou rien encore ;
- même remarque que le lien d'invitation si la campagne n'est pas lancée.

Le bot ne lit pas le nom du serveur (pas de colonne pour le stocker) : le lien vers le salon suffit.

## Fichiers

- `packages/core/src/guild.ts` (+ test, `index.ts`) : `discordBotInviteUrl`, `discordChannelUrl`
- `packages/db/src/testers.ts` (+ `index.ts`) : `registerTester`
- `packages/i18n/src/fr.ts` : `bot.commands.annonce`, `bot.announce.*`, `bot.help.body`, `web.settings.guild.*`
- `apps/bot/src/announce/` : `announce.ts` (lectures et enregistrement), `participate.ts`, `message.ts`, `announce.int.test.ts`, `message.test.ts`
- `apps/bot/src/discord/announce/` : `custom-id.ts`, `handlers.ts` (bouton « Participer », menu), `handlers.test.ts`
- `apps/bot/src/discord/commands/annonce.ts`, `index.ts`, `types.ts`, `commands.test.ts`
- `apps/bot/src/discord/buttons/types.ts`, `index.ts`, `fake-interaction.ts`, `index.ts` (bot)
- `apps/web/src/server/invitation.ts` : création par `registerTester`
- `apps/web/src/app/app/campaigns/[id]/settings/page.tsx`, `apps/web/e2e/join.spec.ts`, `playwright.config.ts`
- docs : `architecture.md` (flux 2), `decisions.md`, `dev-setup.md`, `demo.md` si besoin

## Tests

- Unitaires : garde de la commande (hors serveur, bot absent, pas admin), une / plusieurs / aucune campagne, menu revérifié, contenu de l'annonce (mentions coupées, coupe de la description, lignes omises), réponses du bouton pour chaque résultat, déclaration de la commande (contexte `Guild` seul, `ManageGuild`).
- Intégration (`announce.int.test.ts`) : l'annonce n'enregistre que pour le porteur d'une campagne `ACTIVE` et ne crée aucun testeur ; clic → `Tester` `GUILD` `INVITED` + `send-welcome` ; second clic → aucun doublon ; désinscrit, campagne en pause, campagne pleine (limite Gratuit) ; deux clics simultanés → un seul testeur.
- `invitation.int.test.ts` (site) inchangé et vert.
- E2E : la section des réglages montre le lien d'ajout et, après une annonce, le lien vers le salon.
