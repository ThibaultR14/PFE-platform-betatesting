# Architecture

Le _quoi_ est dans [SPEC.md](SPEC.md). Ce fichier décrit le _comment_.

## Vue d'ensemble

```
                 ┌────────────────────────── Vercel ──────────────────────────┐
 Porteur ──────► │ apps/web (Next.js)                                         │
 (navigateur)    │  - pages porteur (campagnes, corpus, dashboard, inbox)     │
                 │  - pages testeur /t/[token], /participation/[token]        │
 Testeur ──────► │  - API routes : Auth.js, webhook Stripe, actions serveur   │
 (lien web)      └───────────────┬────────────────────────────────────────────┘
                                 │ Prisma                 ▲
                                 ▼                        │ envoi tâche (pg-boss)
                 ┌──────────── Railway ─────────────────────────────────────────┐
                 │ PostgreSQL  ◄──────── tables métier + schéma pgboss         │
                 │     ▲                                                        │
                 │     │ Prisma + pg-boss                                       │
                 │ apps/bot (Node, process permanent)                           │
                 │  - client discord.js (connexion permanente, interactions)    │
                 │  - workers pg-boss : send-microtest, reminder, reply,        │
                 │    fallback-email, scheduler (tick toutes les minutes)      │
                 └─────┬───────────────────────────────────────┬────────────────┘
                       ▼                                       ▼
                   Discord API                        Resend (email)
 Services externes appelés par web : API IA (packages/ai : Groq par défaut), Stripe
```

## Paquets

| Paquet          | Rôle                                                                                                      | Utilisé par |
| --------------- | --------------------------------------------------------------------------------------------------------- | ----------- |
| `packages/db`   | Schéma Prisma, migrations, client, données de démo, actions d'un testeur partagées (accord, pause, stop…) | web, bot    |
| `packages/core` | Logique métier pure et testable : calcul du prochain envoi, règles de relance, quotas, transitions d'état | web, bot    |
| `packages/jobs` | Contrat des tâches pg-boss : noms, payloads Zod, clés anti-doublon, `enqueue()`, `registerWorkers()`      | web, bot    |
| `packages/ai`   | Prompts, appels LLM, validation Zod, calcul de coût, écriture `AiUsage`                                   | web         |
| `packages/i18n` | Tous les textes (FR), clés typées                                                                         | web, bot    |
| `apps/web`      | Interface et API                                                                                          | —           |
| `apps/bot`      | Bot Discord et workers                                                                                    | —           |

**Règle :** `apps/web` et `apps/bot` ne s'appellent jamais directement. Ils communiquent seulement par la BDD et les files pg-boss. Le web place une tâche (par ex. `reply` quand le porteur répond à une question), et le bot l'exécute.

## Flux principaux

### 1. Génération et découpage du corpus

1. Sur un corpus vide, le porteur clique « Générer avec l'IA » (onglet Corpus). La fenêtre rappelle la description du produit utilisée.
2. La server action appelle `generateCampaignCorpus` (`apps/web/src/server/generation.ts`, `server-only`), qui appelle `ai.generateCorpus`. Refusé avant tout appel si le porteur a épuisé ses opérations IA du mois (`server/quota.ts`, `core.canAdd`).
3. `packages/ai` demande une sortie JSON structurée (schéma Zod) au fournisseur (`AiProvider` choisi par `AI_PROVIDER` : Groq par défaut, Gemini, Claude, ou simulé avec `fake`), puis vérifie chaque micro-test et chaque question avec les règles de l'éditeur (`core.parseMicroTestInput`, `core.parseQuestionInput`). Réponse invalide, coupée ou refusée : **une seule** nouvelle tentative, avec la liste des erreurs. Deux échecs : erreur lisible (`invalidOutput`, `refused`, `unavailable`).
4. Chaque appel facturé (même raté) écrit une ligne `AiUsage` (modèle, tokens, coût calculé par `ai.costUsd`). Les appels d'un même clic partagent un `operationId` : le quota compte les opérations, pas les appels.
5. Le brouillon est enregistré (`MicroTest`, `Question`) dans une transaction qui verrouille la campagne et revérifie que le corpus est vide : deux générations simultanées n'en enregistrent qu'une.
6. « Découper avec l'IA » (#10) : `proposeSplit` (`apps/web/src/server/split.ts`) envoie à `ai.splitIntoMicroTests` les questions des micro-tests **jamais attribués** à un testeur, avec des références courtes (`q1`, `q2`…). Le modèle les range dans des micro-tests de 3 à 5 questions sans les réécrire ; `core.checkSplit` vérifie qu'aucune n'est perdue, inventée ou en double (même boucle de nouvelle tentative, `AiUsage.kind = SPLIT`). Rien n'est enregistré : la fenêtre montre l'avant / après.
7. « Appliquer » : `applySplit` revérifie la proposition (`core.parseSplitGroups`, `core.checkSplit` contre le corpus actuel), verrouille la campagne et ses micro-tests, crée les nouveaux micro-tests après ceux déjà attribués, y déplace les questions (même id, même version) et efface les anciens. Corpus changé entre-temps : `changed`, rien n'est modifié. Le porteur relit et modifie dans l'éditeur, puis lance la campagne.

### 2. Arrivée d'un testeur

- **Par lien d'invitation** (lien affiché dans l'onglet Réglages) : `/join/[inviteCode]` présente la campagne → `/join/[inviteCode]/connect` part vers Discord (OAuth testeur, scopes `identify guilds.join`, séparé d'Auth.js) → `/join/callback` pose une session d'invitation **chiffrée** de 15 min (`core.sealJoinSession` : id et pseudo Discord, jeton d'accès, code d'invitation ; rien en base) → page d'accord (données collectées, lien `/confidentialite`, email facultatif pour l'email de secours) → « J'accepte » : `acceptInvitation` (`apps/web/src/server/invitation.ts`) valide l'email (`core.parseTesterEmail` ; invalide : erreur sous le champ, rien n'est fait et la session est gardée pour corriger), ajoute le testeur au serveur commun **depuis le site** (`PUT /guilds/{hub}/members/{user}`, jeton du bot), crée le `Tester` en `INVITED` **sans** `consentAt`, avec l'email s'il y en a un (unique par compte Discord et campagne, `registerTester` : campagne verrouillée, limite de l'offre revérifiée) et envoie `send-welcome` (pg-boss « envoi seulement », `jobs.createSenderBoss`). « Je refuse » : la session est oubliée, rien n'est créé. Campagne pas `ACTIVE` : message adapté, pas d'inscription.
- **Par le serveur du porteur** (#29) :
  - le porteur ajoute le bot à son serveur avec le lien de l'onglet Réglages (`core.discordBotInviteUrl` : scopes `bot` et `applications.commands`, aucune permission, pas de redirect), puis tape `/annonce-campagne` dans un salon ;
  - la commande n'existe que sur un serveur et Discord la cache sans le droit « Gérer le serveur » (`default_member_permissions`). Le bot revérifie (`checkAnnounce`, `apps/bot/src/discord/announce/handlers.ts`) : serveur, droit `ManageGuild` du membre, bot membre du serveur (sinon il ne pourrait écrire à personne). Puis il lit les campagnes `ACTIVE` dont le porteur a ce compte Discord (`User.discordId`) : aucune → refus, plusieurs → menu éphémère (`announce`), revérifié au choix ;
  - `recordAnnouncement` (`apps/bot/src/announce/announce.ts`) écrit `discordGuildId` et `announceChannelId` par une mise à jour conditionnelle (`ACTIVE`, même porteur). L'annonce est la **réponse publique** à l'interaction (webhook : aucun droit du bot dans le salon), sans mention (`allowedMentions: { parse: [] }`), avec le bouton `participate:<campaignId>`. L'onglet Réglages lie au salon (`core.discordChannelUrl`) ;
  - clic sur « Participer » : `participate` (`apps/bot/src/announce/participate.ts`), mêmes règles que le lien d'invitation (campagne `ACTIVE`, désinscrit pas réinscrit, `INVITED` → accueil replacé, limite de l'offre). Le `Tester` (`GUILD`, `INVITED`, nom affiché Discord) est créé par `registerTester` (`@microbeta/db`, partagé avec `acceptInvitation`), puis `send-welcome`. Réponse éphémère.
  - Seul ce clic crée un testeur : un membre qui ne clique pas n'existe pas pour le bot. Le serveur partagé qui permet les messages privés est celui du porteur.
- **Par email, sans Discord** (#107) : voir **2 ter**.
- **Dans les deux premiers cas**, `send-welcome` envoie le message privé d'accueil avec le bouton « J'accepte de participer ». **Seul ce clic** renseigne `consentAt` et passe le testeur en `ACTIVE` (voir `docs/decisions.md`).
- Le premier `Assignment` (micro-test n°1, `core.firstAssignment`) est planifié au moment du clic. Un double clic n'en crée qu'un.

### 2 bis. Lancement et cycle de vie de la campagne

- Statuts (`core.nextCampaignStatus`) : `DRAFT` --lancer--> `ACTIVE` <--reprendre/pause--> `PAUSED`, et `ACTIVE` ou `PAUSED` --terminer--> `DONE` (définitif). Toute autre transition est refusée.
- « Lancer » (en-tête de la campagne) : `changeCampaignStatus` (`apps/web/src/server/campaign-status.ts`) verrouille la campagne, revérifie la transition et le corpus (`core.launchErrors` : au moins un micro-test, chacun avec au moins une question, aucune question vide, date limite à venir) dans la même transaction. Les erreurs s'affichent une par une, avec le micro-test en cause.
- Pause : le scheduler n'envoie rien (`core.isDue` exige une campagne `ACTIVE`) ; à la reprise, ce qui est arrivé à échéance part au tick suivant.
- Onglet Réglages : `cadenceHours`, `reminder1Hours`, `reminder2Hours` (`core.parseRhythmInput` : 1 à 720 h, relance 2 après relance 1), modifiables tant que la campagne n'est pas terminée. Valent pour les prochains envois.

### 2 ter. Testeur par email (#107)

`Tester.channel` (`DISCORD` ou `EMAIL`) est fixé à l'inscription. Un testeur `EMAIL` n'a pas de `discordUserId` (contrainte SQL `Tester_channel_contact_check`), et son adresse est unique dans la campagne (index partiel : deux testeurs Discord peuvent avoir la même adresse de secours).

- **Inscription** : formulaire « Continuer par email » de `/join/[inviteCode]` (masqué avec `TESTER_EMAIL_SIGNUP="off"`) → `signUpByEmail` (`apps/web/src/server/email-signup.ts`) → `registerTester`, puis `send-welcome`. La réponse est **la même** pour une adresse nouvelle, inscrite ou désinscrite : la page est publique et ne doit pas dire qui participe.
- **Mail de confirmation** : pas d'accord donné, donc pas de nom (l'adresse n'est pas vérifiée). Se réinscrire le redemande, 3 fois au plus, à 10 minutes d'intervalle (`core.mayResendConfirmation`).
- **« Ma participation »** (`/participation/<jeton>`, `apps/web/src/server/participation.ts`) remplace les boutons du bot : accord, progression, pause, reprise, question, arrêt, micro-test suivant.
  - Le jeton est un JWT signé avec `TESTER_LINK_SECRET` comme ceux de `/t/`, mais d'une autre audience (`core.signParticipationLink`) : l'un n'ouvre pas la page de l'autre. Il vaut **180 jours**, comme les liens `/t/` mis dans les emails : c'est le seul moyen de répondre et de se désinscrire.
  - Les liens des emails portent une intention (`?action=pause`…) qui affiche une demande de confirmation. **Un GET ne change jamais rien** : des messageries ouvrent les liens pour les analyser.
- **Actions partagées** (`packages/db/src/tester-actions.ts`) : `acceptConsent`, `changeTesterStatus`, `askOwner`, `lookupNextNow`. Le bot passe le compte Discord qui a cliqué, le site passe `"link"` après avoir vérifié le jeton. Mêmes règles pour les deux canaux.
- **« Micro-test suivant »** : `startNextMicroTest` passe l'assignment `SENT` sans email et redirige vers sa page `/t/`.
- **Envois** (`apps/bot`) : `send-welcome`, `send-microtest`, `reminder` et `reply` lisent `channel` et passent par `deliverEmail` (`email/deliver.ts`), le pendant de `deliverDm`. Mêmes vérifications, même journal `OutboundMessage`, mêmes mises à jour dans la même transaction.
  - **Pas de doublon** : clé d'idempotence Resend tirée de ce qui est envoyé (`microtest/<assignmentId>`, `reminder/<assignmentId>/<n>/…`). Une tâche rejouée après un envoi réussi reçoit `409 invalid_idempotent_request` (le jeton a changé) : compté comme envoyé.
  - **Échecs** : refus définitif de Resend → `FAILED` et `PermanentJobError`, le statut du testeur ne change pas (`UNREACHABLE` est réservé à Discord). 429, 5xx, réseau → nouvel essai.
  - Emails espacés de 250 ms (`email/throttle.ts`).
- **Scheduler** : il ne place des tâches que pour les canaux configurés (`availableChannels`, `jobs.ts`). Sans Discord, le bot sert les testeurs par email, et inversement.

### 3. Envoi, réponse, relance

- **Le scheduler** (cron pg-boss, toutes les minutes) sélectionne les `Assignment` à envoyer d'après `core.isDue` (`SCHEDULED` et `scheduledAt <= now`, testeur `ACTIVE` avec accord, campagne `ACTIVE` avant sa date limite, micro-test non archivé), 100 au plus par tick, et place une tâche `send-microtest` pour chacun. Il passe ensuite sur les micro-tests envoyés pas finis pour les relances (voir **Relances** plus bas).
- **Le scheduler** passe aussi en `SKIPPED` les assignments `SCHEDULED` dont le micro-test a été archivé après leur planification, et planifie le micro-test suivant à la même date.
- **`send-microtest`** revérifie `core.isDue`, puis envoie un seul message privé : l'intro et la première question avec ses boutons de réponse, plus le bouton « Répondre sur le web ». L'assignment passe `SENT`.
  - **L'intro situe le testeur** (#100) : le titre, puis le nom de la campagne et « micro-test n sur N » (`core.microTestStep` : rang parmi les micro-tests actifs, rien pour un micro-test archivé), puis la durée. Les relances reprennent le rang, et le message de fin donne la progression de `core.testerJourney` (« k micro-tests terminés sur N »), comme 📊 « Où j'en suis ? ».
  - **Avec des documents** (#84, `apps/bot/src/microtest/documents.ts`) : deux messages. D'abord l'intro et les documents (fichiers en pièces jointes, liens en boutons lien), puis la première question. L'assignment passe `SENT` entre les deux : une tâche rejouée ne renvoie jamais les documents. Si la question échoue alors, l'échec est journalisé et ce sont les relances qui la reposeront. Les fichiers partent en pièces jointes jusqu'à 8 Mio au total (10 au plus). Au-delà, ou pour un lien de plus de 512 caractères, le bouton mène à la page web signée. Le contenu des fichiers est lu au moment de l'envoi seulement.
- **Lien vers la page web** : `${PUBLIC_WEB_URL}/t/<jeton>`. Le jeton est un JWT HS256 signé avec `TESTER_LINK_SECRET` (partagé par le site et le bot), valable 7 jours, qui désigne un testeur et un assignment. `core.signTesterLink` le crée côté bot, `core.verifyTesterLink` le vérifie côté site (expiré, modifié ou signé pour un autre usage → refusé). La page vérifie ensuite l'état de l'assignment.
- **Composants sous chaque question** : 5 boutons (note), Oui/Non, un bouton par choix jusqu'à 5 choix puis un menu (choix unique), un menu (choix multiple), un bouton « Répondre » qui ouvre une fenêtre de saisie (texte), et « Passer » si la question est facultative. Leur `customId` vaut `<préfixe>:<assignmentId>:<questionId>:<version>[:<valeur>]` : une question modifiée entre l'envoi et le clic est reposée à jour, sans rien enregistrer. Le bot ne lit pas les messages écrits (intent `Guilds` seul).
- **Chaque réponse** (interaction Discord ou envoi du formulaire web) crée une `Answer` avec `questionSnapshot` (`{ type, prompt, options, version }`, `core.questionSnapshot`) et la valeur vérifiée par `core.parseAnswer`. La question suivante est la première question active sans `Answer` (`core.nextQuestion`). `currentQuestionIdx` suit son rang, pour l'affichage.
- **Valeurs d'`Answer.value`** : TEXT `string`, RATING `number` (1 à 5), YESNO `boolean`, SINGLE `string` (le texte du choix), MULTI `string[]`. **`null` : question facultative passée**. Les statistiques (#14) l'ignorent, l'export CSV (#15) laisse la case vide, la page web (#17) l'enregistre pour une question facultative laissée vide.
- **Verrou** : `recordAnswer` commence par `SELECT … FOR UPDATE` sur l'assignment. Deux réponses simultanées (double clic, ou Discord et la page web) passent l'une après l'autre, et le micro-test est terminé une seule fois. La page web prend le même verrou.
- **Page web de secours** (`/t/<jeton>`, `apps/web/src/server/tester-page.ts`) : vérifie le jeton, puis affiche les questions actives ; celles déjà répondues (dans Discord) sont en lecture seule et sautées. `submitWebAnswers` enregistre toutes les réponses manquantes d'un coup (canal `WEB`, `questionSnapshot`), **tout ou rien** (une erreur : rien n'est enregistré ; une question modifiée depuis l'ouverture : rien, et la page se recharge), puis termine le micro-test. La planification du suivant est **le même code que le bot** : `planNextAssignment`, dans `@microbeta/db`.
- **Documents d'un micro-test** (#83, `apps/web/src/server/resources.ts`) : liens et fichiers (`MicroTestResource`), gérés dans la section « Documents » de la page du micro-test. Le contenu d'un fichier est dans `MicroTestFile` (Postgres, `bytea`), lu seulement pour le servir. Règles dans `core/resources.ts` : 10 documents par micro-test, 4 Mo par fichier, PDF/PNG/JPEG/WebP reconnus à la signature. Servis par `/app/campaigns/<id>/documents/<doc>` (porteur de la campagne) et `/t/<jeton>/documents/<doc>` (testeur du lien signé, document de son micro-test, pas désinscrit), avec `nosniff`, `Cache-Control: private, no-store`, et une CSP `sandbox` pour les images. La page testeur liste les documents sous les consignes ; le bot les envoie aussi dans Discord (#84, voir `send-microtest`).
- **Quand le micro-test est fini** : `COMPLETED`, et l'`Assignment` suivant est créé avec `scheduledAt = completedAt + cadenceHours` (`core.nextAssignment` : premier micro-test actif sans assignment pour ce testeur). Le testeur reçoit un message de fin qui annonce le suivant.
- **Un testeur en pause** peut finir le micro-test en cours. Un testeur désinscrit ne peut plus répondre.
- **Relances** (#26, `core/reminders.ts`, `apps/bot/src/reminder/`) :
  - **Règle** : `core.nextReminderAction(assignment, campaign, now)` renvoie `none`, `reminder1`, `reminder2` ou `markInactive`.
    - Relance 1 à `sentAt + reminder1Hours`, relance 2 à `sentAt + reminder2Hours`.
    - Passage en `INACTIVE` un écart plus tard (`gap = reminder2Hours − reminder1Hours`). Par défaut : J+1, J+3, inactif à J+5.
    - Chaque étape attend aussi `gap` après la précédente, et un silence depuis la dernière réponse au micro-test (`reminder1Hours` pour la relance 1, `gap` ensuite).
    - Rien ne se passe pour un testeur autre que `ACTIVE` (`mayContact(status, "REMINDER")`), ni pour une campagne pas `ACTIVE` ou dont la date limite est passée.
  - **Le scheduler** (`reminder-tick.ts`) :
    - il lit les assignments `SENT` / `IN_PROGRESS` de testeurs `ACTIVE` dans des campagnes `ACTIVE`, par pages de 500 dans l'ordre des `id`, et applique la règle en JS ;
    - `reminder1` / `reminder2` : il place une tâche `reminder` (clé `reminder:<id>:<n>`) ;
    - `markInactive` : il passe le testeur `INACTIVE` par une mise à jour conditionnelle, sans message.
  - **La tâche `reminder`** (`send-reminder.ts`) :
    - elle revérifie `core.nextReminder` : micro-test ouvert, testeur et campagne qui permettent l'envoi, les n − 1 relances précédentes parties et pas celle-ci ;
    - elle envoie une phrase de rappel, puis la question en cours (la première sans réponse) avec ses boutons. Cela repose aussi une question qui n'a pas pu partir (1re question après les documents, question suivante en échec) ;
    - après l'envoi, `reminderCount` et `lastReminderAt` sont mis à jour avec l'`OutboundMessage` `REMINDER` ;
    - messages privés fermés : le testeur passe `UNREACHABLE`. S'il ne reste aucune question (toutes archivées), le micro-test est terminé et le suivant planifié.
  - **« Relancer maintenant »** (tableau de bord, `apps/web/src/server/reminders.ts`) : la relance suivante, avec la même clé que le scheduler, sans attendre les délais. Le bouton n'apparaît que si `core.nextReminder` le permet (donc plus après 2 relances).
  - **Retour d'un inactif** :
    - une réponse (Discord ou web, `core.statusAfterAnswer`) le repasse `ACTIVE` ;
    - « Reprendre » aussi (`resume` est permis depuis `INACTIVE`), et toute reprise remet le `reminderCount` du micro-test en cours à 0 : le cycle repart.
- **Testeur injoignable et email de secours** (#30, `apps/bot/src/outbound.ts`, `apps/bot/src/email/`) :
  - **Déclencheur** : Discord refuse un message privé (50007, plus de serveur en commun, compte supprimé). `deliverDm` passe le testeur `ACTIVE` → `UNREACHABLE` (mise à jour conditionnelle, dans la transaction de la ligne `FAILED`). Seul l'appel qui a fait ce passage place `fallback-email`, et seulement si le testeur a un email : plusieurs refus simultanés donnent une seule tâche. Si la tâche ne part pas, le testeur repasse `ACTIVE` et l'erreur est relancée, et la tâche d'envoi sera réessayée.
  - **La tâche `fallback-email`** (`send-fallback-email.ts`) relit le testeur et n'envoie rien dans ces cas :
    - il n'est plus `UNREACHABLE` (`core.mayContact(status, "FALLBACK_EMAIL")`) ;
    - il n'a pas d'email ;
    - la campagne est finie (`core.campaignOver`) ;
    - un email est déjà parti pour cet incident, c'est-à-dire après le dernier message privé réussi (`core.fallbackEmailSent`).
  - **Le lien** (`core.fallbackEmailAssignment`) mène au micro-test en cours ou, à défaut, à celui que le bot n'a pas pu envoyer (même règle que `core.isDue`, sauf le statut du testeur). Ce dernier passe `SENT` avec la ligne `OutboundMessage` `FALLBACK_EMAIL` : il a été remis par email, et la page web l'accepte. Sans micro-test à faire, ou sans lien configuré, l'email explique seulement comment revenir sur Discord.
  - **Envoi** par Resend (`email/resend.ts`, `fetch`, texte brut), avec la clé d'idempotence `fallback-email/<jobId>` : un nouvel essai après un envoi réussi ne renvoie pas l'email. Refus de Resend (4xx sauf 429) : `FAILED` et `PermanentJobError`. Le reste : `FAILED`, puis pg-boss réessaie. Sans `RESEND_API_KEY`, la tâche échoue.
  - **Retour** : le testeur rouvre ses messages privés puis clique « Reprendre » (`/reprendre` ou ▶️, `resume` est permis depuis `UNREACHABLE`). Une réponse ne le réactive pas, parce qu'elle ne prouve pas qu'on peut de nouveau lui écrire. Si Discord refuse encore, il repasse `UNREACHABLE` sans second email.
  - **Collecte de l'email** (#96) : champ facultatif de la page d'accord du lien d'invitation, enregistré à la création du testeur. Le porteur ne le voit pas. La voie « serveur du porteur » ne le demande pas. En test manuel : `welcome:test --email=<adresse>`.

### 3 bis. Tableau de bord du porteur

- Onglet ouvert par défaut sur une campagne. `getCampaignProgress` (`apps/web/src/server/progress.ts`) lit testeurs et assignments, puis `core.progressMatrix` donne une case par micro-test actif (`NONE`, statut de l'assignment, ou `LATE` quand la relance 1 est due, `core.isLate`) et `core.completionRate` le taux (désinscrits exclus).
- `AutoRefresh` recharge les composants serveur (`router.refresh()`) toutes les 30 s quand l'onglet est visible.
- Onglet Réponses : `getCampaignResults` (`apps/web/src/server/results.ts`) lit les réponses par question ; `core.resultsByVersion` les regroupe par **version de la copie** (`Answer.questionSnapshot`) puis `core.aggregateAnswers` agrège selon le type (moyenne et répartition, comptes par choix, oui/non, textes). Une question modifiée en cours de campagne a donc une série de résultats par version. Micro-tests et questions archivés restent affichés s'ils ont des réponses.
- Export CSV : `GET /app/campaigns/<id>/export` (`requireOwner`, filtre sur le porteur) → `exportCampaignAnswers` (`apps/web/src/server/export.ts`) → `core.answerExportRows` (une ligne par réponse, question telle que posée) puis `core.toCsv` (BOM UTF-8, `;`, CRLF, formules neutralisées). Pas d'email de testeur dans le fichier.

### 4. Questions des testeurs

- **Boutons de base** (« panneau », `apps/bot/src/tester/message.ts`) : ℹ️ _Qui es-tu ?_, ⏰ _Jusqu'à quand ?_, 📊 _Où j'en suis ?_, puis ⏸ _Pause_ (▶️ _Reprendre_ en pause), ❓ _Poser une question_ et 🛑 _Stop_. Ils portent l'id du testeur (`<préfixe>:<testerId>`), donc la campagne. Ils remplacent le bouton « J'accepte » après l'accord, et suivent chaque message de fin de micro-test.
- ℹ️ ⏰ 📊 relisent la BDD à chaque clic (`loadTesterOverview`) et répondent en éphémère ; la progression vient de `core.testerJourney`. Les dates sont des horodatages Discord (`<t:…:D>`, `<t:…:R>`), affichés dans le fuseau du testeur.
- Pause, reprise et stop passent par `changeTesterStatus` (`apps/bot/src/tester/status.ts`) : transitions de `core.testerActionOutcome` (ACTIVE ⇄ PAUSED, tout sauf OPTED_OUT → OPTED_OUT), mise à jour **conditionnelle** (`status IN from`). Le statut suffit : le scheduler et `send-microtest` (`core.isDue`), `recordAnswer` et `send-welcome` le relisent. 🛑 demande une confirmation ; `/stop` non.
- **Règle commune des envois** : `core.mayContact(status, kind)` dit quel type de message (`OutboundMessage.kind`) peut partir à quel statut. Un désinscrit ne reçoit plus rien. Toute tâche qui écrit à un testeur la vérifie au moment d'envoyer.
- Commandes `/aide`, `/question`, `/suivant`, `/pause`, `/reprendre`, `/stop` : elles agissent sur les campagnes en cours du compte Discord (`ongoingCampaigns` : accord donné, pas désinscrit, campagne `ACTIVE` ou `PAUSED`). Plusieurs campagnes : un menu de sélection (`campaign:<action>`) demande laquelle.
- **⏭️ « Micro-test suivant » et `/suivant`** (#105, `apps/bot/src/tester/next-now.ts`) : le micro-test suivant sans attendre le délai entre deux micro-tests. `core.nextNowDecision` reprend les conditions de `core.isDue` sauf `scheduledAt <= now` : testeur `ACTIVE` avec accord, campagne `ACTIVE` avant sa date limite, aucun micro-test en cours (`SENT` / `IN_PROGRESS` : à finir d'abord), puis le plus ancien assignment `SCHEDULED` d'un micro-test actif avec au moins une question. `sendNextNow` avance son `scheduledAt` à maintenant (mise à jour conditionnelle) et place `send-microtest` avec la clé du scheduler : deux `/suivant` n'en envoient qu'un, et la tâche revérifie `core.isDue`. Le bouton `next:<testerId>` est sous le message de fin d'un micro-test (au-dessus du panneau, `completionComponents`) quand le suivant est à une heure ou plus et le testeur pas en pause (`offersNextNow`) ; envoyé, il disparaît du message.
- **Question au porteur** : ❓, `/question` (ou le menu `campaign:question`) ouvre une fenêtre de saisie (`askm:<testerId>`). Le bouton l'ouvre sans lire la BDD ; tout est vérifié à l'envoi par `askOwner` (`apps/bot/src/question/ask.ts`) : testeur existant, même compte Discord, `core.mayAskOwner` (les statuts à qui une réponse peut partir), texte validé par `core.parseTesterQuestion`. Elle crée un `TesterQuestion` `OPEN`, visible dans l'inbox du site, et confirme en éphémère.
- Une fenêtre ouverte depuis une commande arrive sans message d'origine : `client.ts` la route vers les `forms` (`FormInteraction`, sans `message` ni `update`), les seules fenêtres utilisables d'une commande.
- Boîte de réception `/app/inbox` (compteur des questions en attente dans l'en-tête), filtrable par campagne et par état. Toutes les requêtes filtrent sur `tester.campaign.ownerId`.
- Quand le porteur répond, `replyToQuestion` (`apps/web/src/server/inbox.ts`) fait passer la question en `ANSWERED` par une mise à jour **conditionnelle** (`status = OPEN`) ; seule la requête qui a réussi ce passage envoie la tâche `reply` (un double envoi n'en crée qu'une). Si la tâche ne part pas, la question repasse en `OPEN`.
- Tâche `reply` (`apps/bot/src/question/send-reply.ts`) : relit la question et n'envoie rien si elle a disparu (testeur supprimé), n'est pas `ANSWERED`, a déjà été remise (`replySentAt`) ou si `core.mayContact(status, "REPLY")` refuse (désinscrit). Sinon : message privé (qui répond, la question rappelée sur une ligne, la réponse entière, le panneau), puis `replySentAt` et `OutboundMessage` `REPLY` `SENT` dans une transaction. Messages privés fermés : `FAILED`, testeur `ACTIVE` → `UNREACHABLE` ; autre erreur : relancée.

### 5. Paiement

- Page **Mon offre** (`/app/offre`) : « Passer à Pro » crée (une fois) un client Stripe pour le porteur, puis une session **Checkout** (`mode: subscription`, `client_reference_id` = id du porteur). « Gérer mon abonnement » ouvre le **portail client** Stripe (factures, carte, annulation).
- **Webhook** `POST /api/stripe/webhook` (`apps/web/src/server/billing.ts`) : signature vérifiée sur le corps brut (`STRIPE_WEBHOOK_SECRET`, 400 sinon). Pour `checkout.session.completed` et `customer.subscription.created|updated|deleted`, l'abonnement est **relu chez Stripe** et son état recopié (`core.syncedPlan` : `active`, `trialing`, `past_due` → PRO, le reste → FREE). Idempotent par construction : rejeu et désordre donnent le même résultat. Échec du traitement : 500, Stripe réessaie.
- Limites des offres : `core.PLAN_LIMITS`, appliquées côté serveur (`core/quota.ts` pour les règles, `apps/web/src/server/quota.ts` pour les compteurs) au lancement d'une campagne, à l'inscription d'un testeur et avant chaque opération IA. Refus : `quotaReached`, affiché par `QuotaReached` avec un lien vers Mon offre. Consommation : `QuotaMeter` (liste des campagnes, Mon offre, Corpus, Tableau de bord). Détails : docs/decisions.md (2026-12-06).

### 6. Connexion du porteur

- Auth.js v5, provider Discord, sessions JWT sans adapter (voir `docs/decisions.md`). À la connexion, le `User` est créé ou mis à jour par `discordId`, et le cookie porte son id.
- `apps/web/src/proxy.ts` redirige `/app/...` vers `/connexion` sans cookie valide (contrôle optimiste, sans BDD).
- Chaque page et action porteur appelle `requireOwner()` (`apps/web/src/server/session.ts`), qui relit le `User` en BDD. Les lectures de données porteur (`apps/web/src/server/`) prennent toujours l'id du porteur et filtrent dessus.

### 7. Page admin

- `/admin` (`apps/web/src/app/admin`) : `requireAdmin()` relit le porteur connecté et vérifie son `discordId` dans `ADMIN_DISCORD_IDS` (`core.parseAdminDiscordIds`). Non-admin : 404 ; sans session : le proxy redirige vers la connexion.
- `apps/web/src/server/admin.ts` : coût IA total et du mois, coût par mois (heure de Paris) et par porteur agrégé en SQL (opérations = `operationId` distincts, comme le quota), derniers `OutboundMessage` en échec sans donnée du testeur.

### 8. Suppression RGPD d'un testeur

- `apps/web/src/server/tester-deletion.ts` : supprime la ligne `Tester` ; la cascade (`onDelete: Cascade`) emporte `Assignment`, `Answer`, `TesterQuestion` et `OutboundMessage`. Côté porteur, `deleteOwnerTester` filtre sur `campaign.ownerId` (bouton dans la matrice du tableau de bord). Côté admin, `findTesterRecords` / `deleteTesterRecords` travaillent sur l'id Discord ou l'email, toutes campagnes confondues (section de `/admin`, recherche `?testeur=<id Discord ou email>`, validé par `core.parseTesterIdentifier`). Par email : testeurs par email et emails de secours, casse ignorée.
- Les tâches pg-boss déjà en file pour ce testeur relisent la BDD et s'arrêtent (`unknownTester`, `unknownAssignment`).

## Fiabilité des tâches

- Chaque tâche relit l'état en BDD avant d'agir et ne fait rien si c'est déjà fait. Elle peut donc tourner deux fois sans doublon.
- Les files pg-boss sont en politique `exclusive` : au plus une tâche en attente ou en cours par `singletonKey`. Chaque tâche a une clé par défaut tirée de son payload (`reminder:<assignmentId>:<n>`, `send-microtest:<assignmentId>`…). Un second envoi avec la même clé renvoie `null`.
- Le payload est validé par Zod à l'envoi (`enqueue` lève une erreur) et à la réception (la tâche part en échec définitif, sans appeler le handler).
- Relances pg-boss : 3 nouvelles tentatives après le premier essai (4 au total), avec un délai exponentiel (30 s au départ), sauf pour `scheduler-tick` (cron chaque minute, en UTC, sans relance). Un handler qui lève `PermanentJobError` (`@microbeta/jobs`) part en échec définitif (`deadletter`), sans nouvel essai.
- pg-boss range ses tables dans le schéma Postgres `pgboss`, à côté du schéma `public` géré par Prisma.
- Toutes les dates sont stockées en UTC. L'affichage utilise le fuseau `Europe/Paris` (MVP).
- **Envois aux testeurs** (#31) :
  - **Rythme** : une tâche à la fois par file (`localConcurrency: 1`). Les messages privés de toutes les tâches passent par un seul `DmSender` espacé (`apps/bot/src/discord/throttle.ts`) : un à la fois, au moins 1 s entre deux. Les messages qui suivent un clic du testeur (question suivante, message de fin) partent sans attendre.
  - **Journal** : chaque message privé passe par `deliverDm` (`apps/bot/src/outbound.ts`), qui écrit une ligne `OutboundMessage` (`SENT`, ou `FAILED` avec l'erreur), y compris pour la 1re question après les documents, la question suivante et le message de fin. La ligne `SENT` est écrite dans la même transaction que l'effet de l'envoi (assignment `SENT`, `reminderCount`, `replySentAt`).
  - **Échecs** (`toDmError`, `apps/bot/src/discord/dm.ts`) :
    - messages privés fermés (50007, aucun serveur en commun, compte supprimé) : le testeur `ACTIVE` passe `UNREACHABLE`, sans nouvel essai, et `fallback-email` part si on a son email (#30) ;
    - autre refus 4xx de Discord (`DmRejectedError`) : `PermanentJobError` ;
    - 429, 5xx, délai dépassé, réseau : erreur relancée, donc nouvel essai par pg-boss.
  - **429** : discord.js attend lui-même une limite de 10 s au plus, et lève `RateLimitError` au-delà (`rest.rejectOnRateLimit`, `discord/client.ts`). Le worker n'est donc pas bloqué.

## Schéma de BDD

Le schéma qui fait foi est [`packages/db/prisma/schema.prisma`](../packages/db/prisma/schema.prisma). Le résumé est dans la section _Modèle de données_ de [SPEC.md](SPEC.md).

**Index :**

- `Assignment(status, scheduledAt)` pour le scheduler ;
- `Tester(campaignId, status)` ;
- `Answer(questionId)` pour les agrégats ;
- `AiUsage(userId, createdAt)` pour les quotas mensuels ;
- `MicroTest(campaignId, position)` et `Question(microTestId, position)`.

**Unicités qui empêchent les doublons quand une tâche est rejouée :**

- `Tester(campaignId, discordUserId)`, et `Tester(campaignId, email)` pour les testeurs par email ;
- `Assignment(testerId, microTestId)` ;
- `Answer(assignmentId, questionId)` : une réponse modifiée remplace l'ancienne.

**Suppressions :**

- supprimer une campagne supprime tout ce qui en dépend ;
- supprimer un testeur supprime ses assignments, réponses, questions et le journal de ses messages (RGPD) ;
- `AiUsage.campaignId` passe à `SET NULL` quand la campagne est supprimée, pour garder l'historique des coûts.

**Client :**

- `@microbeta/db` exporte `getPrisma()` (singleton) et `createPrismaClient(url)` ;
- Prisma 7 utilise le driver adapter `@prisma/adapter-pg` ;
- le client est généré dans `packages/db/src/generated/` (non versionné, recréé au `postinstall`).

## Environnements

| Env   | Web                                 | Bot                                             | BDD                                                                                     |
| ----- | ----------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| local | `pnpm dev`                          | `pnpm dev` (bot de test Discord dédié)          | Docker Compose, port 5433 : `microbeta` (dev) et `microbeta_test` (tests d'intégration) |
| CI    | `next build` + `start` (Playwright) | —                                               | service Postgres GitHub Actions (`microbeta_test`)                                      |
| prod  | Vercel (`apps/web`, région `fra1`)  | Railway (`apps/bot/Dockerfile`, `railway.json`) | Railway Postgres ; migrations au déploiement du bot                                     |

Chaque dev a **son propre bot Discord de test** et son propre serveur de test, pour ne pas se marcher dessus. Installation pas à pas : [dev-setup.md](dev-setup.md). Mise en production : [deploy.md](deploy.md).
