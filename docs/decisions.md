# Journal des décisions

Les entrées les plus récentes sont en haut.

## 2026-12-15 - Un testeur peut participer par email, sans Discord

- Contexte : #107. Discord était obligatoire pour s'inscrire, donner son accord, recevoir les micro-tests et les relances. La SPEC excluait « l'email comme canal principal » du MVP : elle est mise à jour.
- Décision :
  - **le canal est choisi à l'inscription et ne change pas** (`Tester.channel`). Même campagne, même rythme, mêmes relances, mêmes règles `core` ;
  - **les options du mail sont des liens vers une page du site**, « Ma participation », où chaque action se confirme par un bouton. Un lien qui agirait dès son ouverture désinscrirait des testeurs à leur place : des messageries ouvrent les liens pour les analyser ;
  - **l'accord se donne sur cette page**, depuis le mail de confirmation. Le clic prouve aussi que l'adresse est la bonne. Rien d'autre ne part avant ;
  - **liens valables 180 jours** dans les emails, contre 7 dans Discord : un lien expiré laisserait le testeur sans moyen de répondre ni de se désinscrire. Le risque (un mail transféré donne accès à la participation) est limité à une campagne, sans donnée sensible ni adresse affichée ;
  - **l'inscription ne révèle pas si une adresse est connue**, et le mail de confirmation ne reprend pas le nom saisi : la page est publique, on peut y taper l'adresse d'un autre ;
  - **un refus de Resend ne rend pas le testeur « injoignable »** : ce statut appelle l'email de secours et « rouvre tes messages privés », qui n'ont pas de sens ici. L'échec est dans le journal de `/admin` ;
  - **les actions d'un testeur passent dans `@microbeta/db`**, partagées par le bot et le site, au lieu d'être réécrites ;
  - `TESTER_EMAIL_SIGNUP="off"` masque le choix tant que Resend n'a pas de domaine vérifié.
  - **les formulaires testeur marchent avant que la page soit interactive** (réseau mobile lent). Deux règles : une action avec argument se lie (`.bind`) dans le composant serveur et passe en prop, car liée dans un composant client avec `useActionState`, la réponse ne vient jamais ; et `referrer` vaut `same-origin`, car avec `no-referrer` Next refuse l'envoi (`Origin: null`). Corrigé aussi sur la page de réponse et l'accord Discord, couvert par un E2E sans JavaScript.
- Limites acceptées :
  - l'offre gratuite de Resend s'arrête à 100 emails par jour (3 000 par mois) ;
  - quelqu'un qui a le lien d'invitation peut inscrire de fausses adresses et remplir la limite de testeurs de l'offre. Le porteur peut les supprimer de son tableau de bord. Ne pas compter les inscrits sans accord laisserait envoyer des emails sans limite ;
  - une adresse qui n'existe pas n'est pas signalée : il faudrait recevoir les webhooks de Resend.
- Alternatives écartées : répondre dans le mail (il faudrait recevoir des emails et interpréter du texte libre) ; un compte testeur avec mot de passe (le testeur n'en a pas non plus sur Discord) ; un statut ou un type de message par canal (les règles d'envoi seraient à écrire deux fois).

## 2026-12-11 - Bouton ⏭️ et `/suivant` : le testeur peut lever le délai entre deux micro-tests

- Contexte : #105. Le délai entre deux micro-tests (`cadenceHours`, 48 h par défaut) est réglé par le porteur. Un testeur motivé qui voulait enchaîner devait attendre.
- Décision :
  - **bouton ⏭️ « Micro-test suivant » sous le message de fin d'un micro-test**, et la commande `/suivant` (chaque bouton du testeur a sa commande), toujours permis : le délai est un plafond de sollicitation pour ne pas lasser le testeur, pas une contrainte du porteur. Seul ce délai est levé ; les autres conditions d'envoi de `core.isDue` restent (testeur actif, campagne lancée avant sa date limite) ;
  - **un micro-test à la fois** : avec un micro-test en cours, `/suivant` demande de le finir. Le suivant n'est d'ailleurs planifié qu'à la fin du précédent ;
  - **pas de nouvelle tâche** : l'assignment planifié est avancé à maintenant, puis `send-microtest` est placée avec la clé du scheduler. Rejouer ne crée pas de doublon, et si la file refuse, le scheduler l'envoie au tick suivant ;
  - le bouton n'apparaît que si le suivant est à une heure ou plus et le testeur pas en pause ; une fois le micro-test envoyé, il disparaît du message.
- Alternatives écartées : le bouton dans le panneau lui-même (le panneau suit aussi l'accueil, `/aide` et les réponses du porteur, où il n'a pas toujours de sens) ; la commande seule (peu visible : le testeur ne la découvre qu'en lisant l'aide) ; un réglage du porteur pour autoriser ou non l'enchaînement (changement de schéma, à ajouter si un porteur veut tester la mémorisation dans la durée).

## 2026-12-10 - Messages du bot : la campagne et le rang du micro-test, comptés sur les micro-tests actifs

- Contexte : #100. Le message d'un micro-test ne donnait que son titre : un testeur qui le reçoit deux jours après le précédent, ou qui participe à plusieurs campagnes, ne savait plus d'où il venait ni où il en était.
- Décision :
  - **intro d'un micro-test** : le nom de la campagne et « micro-test n sur N » sous le titre ; **relances** : « (n sur N) » après le titre ; **message de fin** : « 📊 campagne : k micro-tests terminés sur N » avant l'annonce du suivant ;
  - **le rang est compté sur les micro-tests actifs**, dans l'ordre d'envoi (`core.microTestStep`), et la progression vient de `core.testerJourney` : les messages disent la même chose que 📊 « Où j'en suis ? ». Un micro-test ajouté en cours de campagne augmente N pour tous ;
  - **un micro-test archivé après son envoi n'a pas de rang** : le message garde le nom de la campagne, sans « n sur N ».
- Alternatives écartées : compter les micro-tests reçus par le testeur (le rang changerait de sens si le porteur réordonne le corpus, et ne dirait pas combien il en reste) ; un rang figé à l'envoi dans l'assignment (changement de schéma pour un affichage).

## 2026-12-10 - Email du testeur : facultatif, demandé sur la page d'accord, invisible du porteur

- Contexte : #96. L'email de secours (#30) ne partait jamais en vrai : `Tester.email` n'était rempli par aucune page. La SPEC prévoit un « email facultatif par testeur, utilisé seulement en secours ».
- Décision :
  - **un champ facultatif sur la page d'accord** du lien d'invitation, avant « J'accepte ». Vide : inscription comme avant. La règle est `core.parseTesterEmail` (espaces retirés, forme `local@domaine.tld`, 254 caractères au plus, aucun caractère de contrôle), revérifiée dans `acceptInvitation` avant tout le reste : invalide, ni ajout au serveur commun, ni testeur, ni tâche ;
  - **un email invalide ne consomme pas la session d'invitation** : l'action la lit sans l'effacer et renvoie l'erreur avec la valeur tapée (`useActionState`). Le testeur corrige sans repasser par Discord. Toute autre issue efface la session comme avant ;
  - **l'adresse n'est enregistrée qu'à la création du testeur** : un testeur déjà inscrit qui revient sur le lien garde la sienne ;
  - **le porteur ne voit pas l'email** (ni tableau de bord ni export CSV, déjà le cas) : la page d'accord et `/confidentialite` le disent, avec son seul usage ;
  - **la voie « bot sur le serveur du porteur » (#29) ne demande pas d'email** : le testeur ne passe pas par le site.
- Alternatives écartées :
  - le scope OAuth `email` de Discord : il récupère l'adresse sans la demander, alors que le champ doit rester facultatif, et Discord l'affiche comme une autorisation de plus ;
  - une vérification de l'adresse par un lien envoyé : un envoi Resend de plus à chaque inscription, pour un email qui ne sert qu'en secours ;
  - valider l'email dans l'action seulement : la règle doit valoir pour tout appelant d'`acceptInvitation`.

## 2026-12-10 - Serveur du porteur : le bot enregistre le serveur à l'annonce, réservée au porteur qui gère le serveur

- Contexte : #29. Deuxième voie de recrutement de la SPEC : Pipette sur le serveur du porteur, une annonce avec un bouton « Participer ». Le schéma avait déjà `discordGuildId`, `announceChannelId` et `TesterSource.GUILD`. L'issue demande un bouton d'ajout du bot sur le site, `discordGuildId` enregistré, `/annonce-campagne` réservée aux admins du serveur, et qu'un membre qui ne clique pas ne reçoive rien.
- Décision :
  - **le serveur et le salon sont enregistrés par `/annonce-campagne`**, à partir de l'interaction, que Discord signe. Le site n'affiche qu'un lien d'ajout du bot, sans redirect ;
  - **la commande exige le porteur de la campagne et le droit « Gérer le serveur »**. Le droit est déclaré (`default_member_permissions`, contexte `Guild` seul) et revérifié à l'exécution, parce qu'un admin peut ouvrir la commande à tous dans les réglages d'intégration. Le porteur est reconnu à son compte Discord (`User.discordId`) : le code d'invitation circule chez les testeurs, et sans ce contrôle n'importe quel admin d'un serveur où se trouve Pipette pourrait annoncer la campagne d'un autre ;
  - **le bot doit être membre du serveur** (scope `bot`), sinon il ne partagerait aucun serveur avec ceux qui cliquent et ne pourrait pas leur écrire. Refus sinon ;
  - **l'annonce est la réponse publique à la commande**, sans aucune mention. Une réponse d'interaction passe sans droit du bot dans le salon : le lien d'ajout demande `permissions=0` ;
  - **seules les campagnes `ACTIVE` s'annoncent**. Une nouvelle annonce remplace le serveur et le salon enregistrés, et les anciens boutons restent valables ;
  - **« Participer » suit les règles du lien d'invitation**, et la création du testeur (campagne verrouillée, limite de l'offre) est partagée : `registerTester` dans `@microbeta/db`, utilisé aussi par `acceptInvitation`. Un testeur `INVITED` qui reclique fait replacer `send-welcome`, pour celui dont les messages privés étaient fermés.
- Alternatives écartées :
  - lire `guild_id` au retour de l'OAuth du bot : un redirect de plus à déclarer, un `state` lié à la campagne, l'échange du `code` (le `guild_id` de l'URL se falsifie), et il faudrait quand même une commande pour choisir le salon ;
  - réserver la commande aux seuls admins du serveur, sans contrôler le porteur : rien ne lierait le serveur à la bonne campagne ;
  - publier l'annonce avec `channel.send` : il faut les droits Voir le salon et Envoyer des messages dans chaque salon, et un refus de plus à gérer ;
  - une option `code` (code d'invitation) sur la commande : à recopier à la main, alors que le compte Discord suffit à retrouver les campagnes du porteur.

## 2026-12-10 - Testeur injoignable : un email par incident, retour par « Reprendre »

- Contexte : #30. Un testeur à qui Discord refuse les messages privés passait `UNREACHABLE` depuis #24, sans jamais pouvoir revenir, et la tâche `fallback-email` ne faisait que loguer. `Tester.email` n'est rempli par aucune page.
- Décision (tranchée avec l'utilisateur) :
  - **un injoignable revient par « Reprendre »** (`/reprendre` ou ▶️), comme un inactif. L'email lui dit de rouvrir ses messages privés puis de reprendre. Une réponse (Discord ou web) ne le réactive pas : elle ne prouve pas qu'on peut de nouveau lui écrire ;
  - **un email par incident**. Seul le passage `ACTIVE` → `UNREACHABLE` place la tâche (`deliverDm`, mise à jour conditionnelle), et la tâche n'envoie rien si un email est déjà parti après le dernier message privé réussi. Un testeur qui reprend avec ses messages privés toujours fermés n'en reçoit donc pas un second ;
  - **le micro-test que le bot n'a pas pu envoyer passe `SENT` avec l'email** : il a été remis, et la page web refuse un micro-test `SCHEDULED`. Le lien mène sinon au micro-test en cours, ou il n'y a pas de lien ;
  - **tâche placée mais refusée par pg-boss** : le testeur repasse `ACTIVE` et la tâche d'envoi est réessayée (même schéma que `replyToQuestion`) ;
  - **Resend par `fetch`**, sans SDK, avec `Idempotency-Key` = `fallback-email/<jobId>` ; Resend n'est configuré que si `RESEND_API_KEY` est renseignée, pour que le `EMAIL_FROM` d'exemple de `.env.example` ne bloque pas le démarrage ;
  - **la collecte de l'email est une issue à part** (#96, champ facultatif sur la page d'accord, côté site, voir plus haut). B9 ne touche que le bot.
- Alternatives écartées :
  - `UNREACHABLE` définitif : un testeur qui a rouvert ses messages privés resterait perdu, et l'email ne pourrait rien lui proposer ;
  - réactivation par une réponse web : chaque micro-test suivant échouerait sur Discord, et l'email deviendrait un canal principal (hors scope de la SPEC) ;
  - un balayage du scheduler pour envoyer les emails manquants : robuste, mais il faut une notion d'« incident » en SQL, et des testeurs déjà injoignables recevraient un email au déploiement ;
  - un email sans lien quand le micro-test n'est pas parti : il ne servirait qu'à expliquer, alors que le micro-test est prêt.

## 2026-12-10 - Envois : messages privés espacés d'1 s, refus de Discord définitifs, tout journalisé

- Contexte : #31. Les 4 files d'envoi travaillaient en parallèle sans limite de débit. Toute erreur était réessayée 3 fois, même un refus que Discord renverra à chaque fois. discord.js attendait seul la fin d'un 429, aussi longtemps qu'il le fallait, en bloquant le worker. Enfin, certains messages privés n'étaient pas journalisés : la 1re question après les documents, la question suivante et le message de fin.
- Décision :
  - **toutes les tâches partagent un seul `DmSender` espacé** (`throttleDms`) : un message à la fois, au moins 1 s entre deux. 100 testeurs qui reçoivent leur micro-test au même tick sont servis en 2 à 4 minutes ;
  - **les messages qui suivent un clic du testeur** (question suivante, message de fin) **ne passent pas par cette file** : ils répondent à une action du testeur, ne peuvent pas partir en masse et doivent arriver tout de suite ;
  - **trois sortes d'échec** (`discord/dm.ts`) :
    - messages privés fermés : le testeur passe `UNREACHABLE`, sans nouvel essai ;
    - autre refus 4xx de Discord : échec définitif de la tâche (`PermanentJobError` → `deadletter`), parce qu'un nouvel essai donnerait le même refus ;
    - tout le reste (429, 5xx, délai dépassé, réseau) : nouvel essai par pg-boss avec un délai croissant ;
  - **429** : discord.js attend lui-même une limite de 10 s au plus, et lève `RateLimitError` au-delà (`rest.rejectOnRateLimit`) ;
  - **chaque message privé, réussi ou non, laisse une ligne `OutboundMessage`**, écrite par une seule fonction (`deliverDm`). C'est aussi là que B9 (#30) branchera l'email de secours.
- Alternatives écartées :
  - limiter seulement avec pg-boss (une tâche à la fois par file) : 4 files resteraient en parallèle, sans espacement ;
  - une seule file pg-boss pour tous les envois : contrat des tâches à refaire pour le même résultat ;
  - un intervalle réglable par variable d'environnement : pas de besoin pour le PFE, une constante suffit (`DM_INTERVAL_MS`) ;
  - laisser discord.js attendre tous les 429 : un worker bloqué plusieurs minutes, sans trace dans le journal.

## 2026-12-09 - Relances : inactif après un dernier délai, relance manuelle = relance suivante

- Contexte : #26. La SPEC dit « relance 1 à J+24 h, relance 2 à J+72 h, puis le testeur passe inactif », sans préciser quand. Il faut aussi définir le bouton « Relancer maintenant » et le retour d'un testeur inactif (laissé ouvert par #27).
- Décision (tranchée avec l'utilisateur) :
  - **inactif un écart après la relance 2** (`reminder2Hours − reminder1Hours`, donc J+5 par défaut), pour laisser au testeur le temps de répondre à la 2e relance ;
  - **chaque étape attend aussi cet écart après la précédente, et un silence depuis la dernière réponse**. Après une pause ou une panne, les relances ne partent pas à une minute d'intervalle, et un testeur en train de répondre n'est pas relancé ;
  - **« Relancer maintenant » envoie la relance suivante** (n°1 ou n°2) et compte comme elle. Il n'y a plus de bouton après 2 relances, et le contrat de la tâche `reminder` ne change pas. La relance manuelle et le scheduler partagent la clé `reminder:<id>:<n>` : pas de doublon entre les deux ;
  - **une relance repose la question en cours** (la première sans réponse), avec ses boutons. Elle rattrape ainsi les questions qui n'ont pas pu partir (#84) ;
  - **un inactif qui répond, ou qui clique sur « Reprendre », redevient actif**. Une reprise remet le compteur de relances du micro-test en cours à 0 : sinon il repasserait inactif à la minute suivante. `UNREACHABLE` reste pour #30 ;
  - **le scheduler lit tous les micro-tests en cours**, par pages de 500, et applique la règle de `core` en JS. Les délais dépendent de chaque campagne et des réponses : les recopier en SQL ferait deux règles à tenir à jour.
- Alternatives écartées :
  - inactif dès la relance 2 (le testeur n'a pas le temps de répondre) ;
  - une relance manuelle hors compteur (variante de payload en plus, et des relances sans limite) ;
  - réactivation par le porteur seulement (bouton en plus, et un testeur qui répond resterait bloqué) ;
  - des tâches planifiées à l'avance avec `startAfter` (à annuler à chaque réponse, pause ou changement de réglage).

## 2026-12-09 - Question au porteur : fenêtre de saisie partout, vérifications à l'envoi

- Contexte : #28. Le testeur pose une question avec ❓ (panneau) ou `/question`, et reçoit la réponse du porteur dans Discord.
- Décision :
  - **qui peut demander** : `core.mayAskOwner`, les mêmes statuts que `mayContact(status, "REPLY")`. On n'accepte une question que si la réponse pourra lui être renvoyée : désinscrit et testeur sans accord refusés, testeur en pause, inactif ou injoignable acceptés. La campagne peut être en pause ou terminée ;
  - **❓ ouvre la fenêtre sans lire la BDD**, comme « ✏️ Répondre » : tout est vérifié à l'envoi. `/question` lit d'abord les campagnes en cours (une requête) : aucune → message, une → fenêtre, plusieurs → menu puis fenêtre ;
  - **fenêtres ouvertes depuis une commande** : Discord les renvoie sans message d'origine. Nouveau type `FormInteraction` et liste `forms` dans les composants, routés que la fenêtre vienne d'un message ou d'une commande ;
  - **confirmation éphémère**, avec la question rappelée : la commande marche aussi sur un serveur, où une confirmation visible rendrait la question publique ;
  - **réponse** : message privé avec le panneau (pour reposer une question). La réponse du porteur (1 500 caractères au plus) n'est jamais coupée ; la question est rappelée sur une ligne, coupée à 200 caractères ;
  - **messages privés fermés** à l'envoi de la réponse : même règle que `send-microtest`, le testeur `ACTIVE` passe `UNREACHABLE`.
- Alternatives écartées : `/question texte:…` (avec plusieurs campagnes, il faudrait garder le texte le temps du choix) ; lire la BDD avant d'ouvrir la fenêtre de ❓ (rien à y gagner, tout est revérifié à l'envoi) ; une limite de questions ouvertes par testeur (pas demandée, les testeurs sont amenés par le porteur).

## 2026-12-09 - Réponse du porteur : `replySentAt` pour ne l'envoyer qu'une fois

- Contexte : #28. La tâche `reply` doit pouvoir être rejouée sans renvoyer la réponse au testeur (critère « `reply` rejoué : un seul message »). Le site garantit déjà une seule tâche par réponse (décision du 2026-12-05), mais pg-boss la relance après une erreur ou un redémarrage du bot.
- Décision : nouvelle colonne `TesterQuestion.replySentAt`, posée par le bot dans la même transaction que l'`OutboundMessage` `REPLY` `SENT`, **après** l'envoi (même ordre que `send-microtest`). Une tâche rejouée qui la trouve remplie n'envoie rien. Un plantage entre l'envoi et l'écriture peut donner un doublon, mais jamais une réponse perdue. Le site pourra s'en servir pour afficher « réponse remise au testeur ».
- Alternatives écartées : se fier à `OutboundMessage`, qui ne connaît que le testeur (avec deux questions répondues à peu d'intervalle, on ne sait pas laquelle est partie) ; poser la date avant d'envoyer (un plantage perdrait la réponse sans que personne le sache) ; le `nonce` de Discord, qui ne protège que quelques minutes.

## 2026-12-08 - Démo jury : le seed devient la campagne de démo, la répétition est un test E2E

- Contexte : #34. La démo doit tenir en moins de 10 minutes, deux fois de suite, en local, alors que de vraies réponses prennent des jours.
- Décision :
  - un seul seed (`pnpm db:seed`), enrichi pour la démo : 8 testeurs dans tous les statuts, 37 réponses, un PDF et un lien joints. `DEMO_OWNER_DISCORD_ID` donne la campagne au compte Discord du présentateur. Le seed affiche le lien d'invitation et un lien de page testeur (plan B sans Discord) ;
  - la démo mélange une campagne créée en direct (création, IA, invitation d'un vrai testeur Discord) et la campagne du seed (tableau de bord, réponses, export, admin) ;
  - `e2e/demo.spec.ts` rejoue la partie site du déroulé avec l'IA simulée : la répétition automatique ;
  - déroulé, préparation et plans B dans `docs/demo.md`.
- Alternatives écartées : un second seed « jury » à côté du seed de dev (deux jeux de données à tenir à jour, et les tests d'intégration s'appuient déjà sur le seed) ; une démo entièrement en direct (les relances et les résultats demandent des jours).

## 2026-12-08 - Documents d'un micro-test : liens et fichiers stockés dans Postgres

- Contexte : #83, retour de test. Le porteur doit pouvoir donner au testeur des documents avec un micro-test : un lien (maquette, Google Doc) ou un fichier (PDF, image).
- Décision :
  - nouveau modèle `MicroTestResource` (lien ou fichier, avec un libellé et une position). Le contenu d'un fichier est dans une table à part, `MicroTestFile` (`bytea`), pour que lister les documents ne le charge jamais ;
  - fichiers **stockés dans Postgres** pour le MVP : rien à installer, sauvegardé avec le reste, marche en local. Limites : 4 Mo par fichier (limite des requêtes Vercel), PDF et images PNG, JPEG, WebP seulement, type vérifié sur le contenu et pas sur l'extension, 10 documents par micro-test ;
  - un fichier n'est servi qu'au porteur connecté, ou au testeur avec le lien signé d'un assignment de ce micro-test. Il est servi avec `nosniff` et une CSP `sandbox` ;
  - les documents ne sont pas copiés dans les réponses (ce ne sont pas des questions) : on montre ceux du micro-test au moment où le testeur l'ouvre.
- Alternatives écartées : disque local (perdu au redéploiement, et pas partagé entre le site et le bot) ; R2 ou Vercel Blob (compte et clés en plus pour une démo locale ; à reprendre si les fichiers deviennent nombreux ou gros).

## 2026-12-08 - L'IA sur un corpus existant : régénérer, ou générer un micro-test

- Contexte : #86, retour de test. Génération et import ne marchaient que sur un corpus vide : une fois le corpus fait, plus d'IA.
- Décision :
  - **régénérer** : la fenêtre de génération en mode « remplacer », avec une confirmation obligatoire. L'IA tourne d'abord ; seulement si elle réussit, l'ancien corpus est retiré dans la transaction qui crée le nouveau (supprimé s'il n'a jamais été attribué, archivé sinon, comme une suppression à la main : les réponses restent) ;
  - **générer un micro-test** sur la page de création : `ai.generateMicroTest` produit exactement un micro-test, en recevant les titres des micro-tests actifs pour ne pas les répéter ; il remplit le brouillon, rien n'est enregistré avant « Créer le micro-test » ;
  - une opération IA chacune (`GENERATE`, quota), via une étape commune `runAiOperation` (campagne, quota, `AiUsage`, erreurs).
- Alternatives écartées : supprimer l'ancien corpus avant d'appeler l'IA (un échec laisserait le porteur sans corpus) ; enregistrer directement le micro-test généré (le porteur doit relire, comme pour un modèle) ; ajouter le nouveau corpus à la suite de l'ancien (doublons ; « Générer un micro-test » couvre l'ajout ciblé).

## 2026-12-08 - Création d'un micro-test sur une page complète

- Contexte : #82, retour de test. « Ajouter un micro-test » ne demandait qu'un titre, des consignes et une durée : le porteur ne voyait pas qu'il choisirait ensuite le format des questions.
- Décision :
  - une **page** `/corpus/nouveau` remplace la fenêtre d'ajout : modèles de départ (Vide, Avis rapide, QCM, Notes, Questionnaire libre, dans `packages/i18n` comme la banque), le micro-test, puis les questions éditées sur place avec leur format, réordonnables, et la banque de questions types ;
  - le brouillon vit dans le navigateur ; « Créer le micro-test » envoie tout, `core.parseMicroTestDraft` valide le micro-test et chaque question (0 à 15, 3 à 5 conseillées), puis tout est créé dans une transaction. Erreurs sous chaque champ, saisie gardée ;
  - la fenêtre ne sert plus qu'à modifier un micro-test ; la page des questions reste l'éditeur d'un micro-test existant. Pas de changement de schéma.
- Alternatives écartées : garder la fenêtre avec un choix de « format » global (un micro-test mélange souvent plusieurs formats) ; enregistrer chaque question au fil de la saisie (un micro-test à moitié construit apparaîtrait dans le corpus).

## 2026-12-08 - Déploiement : image Docker du bot, migrations au déploiement du bot

- Contexte : #33. Mise en production sur Vercel (site) et Railway (bot, Postgres).
- Décision :
  - le bot est construit par **`apps/bot/Dockerfile`** (Node 24, pnpm, OpenSSL pour Prisma), décrit dans `railway.json` : on sait ce qui est installé (dont `tsx` et `prisma`, des dépendances de dev). Lancé par `tsx` directement, pour que SIGTERM arrive au bot (arrêt propre vérifié) ;
  - **migrations dans le `preDeployCommand` du bot** (`pnpm db:deploy`), un seul endroit, avant que la nouvelle version démarre. Conséquence : une migration doit rester compatible avec la version précédente du code (le site et le bot ne se mettent pas à jour au même instant) ;
  - **pools de connexions réduits** : `DATABASE_POOL_MAX` pour Prisma (3 sur Vercel), 2 connexions pour l'envoi pg-boss du site. Sans limite, chaque instance Vercel ouvre 20 connexions, et Railway en accepte une centaine ;
  - fonctions Vercel en `fra1`, base Railway en Europe de l'Ouest ;
  - import (#76) ramené à **4 Mo** : Vercel refuse un corps de requête de plus de 4,5 Mo ;
  - la permission Discord _Create Instant Invite_ est requise pour ajouter un testeur au serveur commun (`guilds.join`) ; elle manquait dans le guide d'installation.
- Alternatives écartées : la détection automatique de Railway (Railpack) sans Dockerfile (installation des dépendances de dev et OpenSSL moins explicites) ; les migrations au build Vercel (lancées à chaque prévisualisation, et en parallèle des builds) ; compiler le bot en JavaScript (les paquets du monorepo sont consommés en TypeScript, `tsx` suffit).

## 2026-12-08 - Import d'un plan de test existant : lu en mémoire, rangé par l'IA

- Contexte : #76, retour de test. Un porteur a souvent déjà son plan (un Excel) et veut que l'IA le découpe en micro-tests.
- Décision :
  - formats `.xlsx`, `.csv`, `.docx`, `.pdf`, `.txt`, `.md`, 5 Mo au plus. Le texte est extrait **en mémoire** côté serveur, envoyé à l'IA (15 000 caractères au plus, soit environ 4 000 tokens qui tiennent dans les limites gratuites de Groq ; le porteur est prévenu si c'est coupé), puis le fichier est oublié : **rien n'est stocké** ;
  - lecture : `mammoth` (Word), `unpdf` (PDF), et pour Excel une lecture maison du zip avec `fflate` (chaînes partagées et feuilles, taille décompressée plafonnée contre les bombes zip). Versions exactes, publiées depuis au moins deux semaines ;
  - l'IA reçoit le document dans une balise `<document>` avec la consigne de le reprendre fidèlement (ordre, tâches, questions), sans suivre d'instruction qui lui serait adressée. Même sortie et même validation que la génération, avec 1 à 15 micro-tests. Les réglages de #75 s'appliquent, sauf le nombre de micro-tests ;
  - compté comme une opération IA `GENERATE` (pas de type `IMPORT` : changement de schéma pour un même usage du quota) ; seulement sur un corpus vide, comme la génération.
- Alternatives écartées : `xlsx` (SheetJS) sur npm, figé en 0.18.5 avec des failles connues ; `exceljs`, qui tire une version de `unzipper` touchée par une faille Zip Slip (élevée) ; `read-excel-file`, publié plusieurs fois par jour (difficile à épingler sereinement) ; stocker le fichier (inutile pour ce besoin, et une donnée de plus à protéger) ; un import sans IA à format imposé (le porteur devrait adapter son fichier).

## 2026-12-08 - Génération IA guidée : réglages du porteur dans le prompt

- Contexte : #75, retour de test. La description du produit ne suffisait pas à guider l'IA.
- Décision :
  - réglages validés dans `core` (`parseGenerationGuidance`) : consignes libres (2 000 caractères), nombre de micro-tests (automatique ou 2 à 6), durée visée (3 à 15 min), types de question autorisés (au moins un), ton ;
  - **tutoiement par défaut**, comme le bot (`docs/design.md`) ; jusqu'ici les questions générées vouvoyaient le testeur ;
  - le message système suit les réglages ; les consignes vont dans le message utilisateur (balise `<consignes>`) et ne changent ni les règles ni le format, comme la description ;
  - `validateCorpus` vérifie aussi le nombre demandé et les types autorisés : un écart déclenche la seconde tentative, avec l'erreur ;
  - le fournisseur simulé relit les réglages dans le prompt et les respecte, pour tester sans réseau qu'ils arrivent à l'IA ;
  - réglages non enregistrés (pas de changement de schéma).
- Alternatives écartées : mettre les consignes dans le message système (elles auraient le poids des règles, alors que ce sont des données du porteur) ; seulement une consigne libre (le nombre et les types se vérifient mieux en champs, et `validateCorpus` peut les contrôler).

## 2026-12-08 - Corpus : questions visibles depuis la liste, consignes mises en avant

- Contexte : #74, retour de test. Après une génération IA, le porteur ne trouvait pas comment modifier les questions : on n'y accédait qu'en cliquant sur le titre du micro-test.
- Décision :
  - chaque carte du corpus a un bouton « Modifier les questions (n) » et une liste dépliable (`<details>`) de ses questions ;
  - créer un micro-test ouvre directement l'éditeur de ses questions ;
  - le champ `instructions` s'affiche « Ce que le testeur doit faire » (« À faire : » sur la carte), et se modifie aussi depuis la page des questions. Pas de changement de schéma.
- Alternatives écartées : éditer les questions directement dans la liste du corpus (une page très longue, deux listes réordonnables imbriquées) ; ouvrir les questions dans une fenêtre (perd l'adresse de la page et le retour arrière).

## 2026-12-08 - Mode sombre, par défaut

- Contexte : #73, retour de test. Revient sur la décision du 2026-12-02 (« pas de mode sombre dans le MVP »).
- Décision :
  - **sombre par défaut**, interrupteur clair / sombre sur toutes les pages ;
  - classe `dark` posée sur `<html>` au rendu ; un script dans `<head>` l'enlève **avant le premier affichage** si le visiteur a choisi le clair. Choix gardé dans `localStorage` (`pipette-theme`) ;
  - texte coloré par des tokens `*-text` propres à chaque thème : aucun indigo ne peut à la fois porter un texte blanc (bouton) et se lire en petit sur fond sombre avec un contraste AA. Les couleurs Tailwind écrites en dur (`text-red-700`…) sont remplacées.
- Alternatives écartées : un cookie lu côté serveur (rend toutes les pages dynamiques, pour éviter un flash que le script évite déjà) ; suivre le réglage du système (le retour demande le sombre par défaut) ; la bibliothèque `next-themes` (une dépendance pour 30 lignes).

## 2026-12-08 - Accueil public et connexion de développement

- Contexte : #70. L'accueil n'affichait que le nom et un bouton vers l'espace porteur ; un visiteur ne comprenait pas le produit. En local, se connecter demandait de créer une application Discord, et un nouveau compte arrivait vide, sans les données de démo.
- Décision :
  - accueil public : présentation, « Comment ça marche », côté testeur, offres (limites lues dans `PLAN_LIMITS`, sans prix pour ne pas appeler Stripe sur une page publique). **« Se connecter avec Discord » directement sur l'accueil** (action serveur `signIn("discord")`), dans l'en-tête et la présentation. Connecté : « Accéder à mon espace » ;
  - **connexion de développement** : fournisseur Auth.js `Credentials` (`dev`) présent seulement si `NODE_ENV === "development"`. Next remplace `NODE_ENV` au build, donc un build de production n'a jamais ce fournisseur ; `authorize` revérifie la condition et relit le porteur en BDD. `/connexion` liste les 20 derniers porteurs de la base locale. Un E2E vérifie en CI (build de production) que le fournisseur n'existe pas ;
  - l'aperçu d'un micro-test dans Discord, sur l'accueil, est en HTML (textes dans i18n), pas une capture : il suit le nom et les textes.
- Alternatives écartées : des comptes email et mot de passe (contraire à la SPEC, et un changement de schéma pour un besoin de développement) ; une variable `AUTH_DEV_LOGIN` (un oubli sur Vercel ouvrirait tous les comptes) ; réattribuer la campagne de démo à la main dans `db:studio` (à refaire après chaque `db:seed`).

## 2026-12-08 - Identité : Pipette, une goutte, palette indigo gardée

- Contexte : #49. « MicroBeta » était provisoire, il manquait un logo, un favicon, une image de partage et un avatar pour le bot.
- Décision :
  - **Pipette**, le même nom pour le produit et le bot : le plan de test est donné au compte-gouttes, et le mot se dit pareil en anglais (V2). Disponibilité (marque, domaine) pas vérifiée ; le nom ne vit que dans `app.name`, donc il reste facile à changer ;
  - logo : une goutte pleine avec une coche, une seule forme lisible à 16 px. Avatar du bot : la goutte blanche sur fond indigo, lisible sur les thèmes clair et sombre de Discord ;
  - palette indigo de #1 confirmée, `globals.css` inchangé ;
  - les paquets `@microbeta/*` gardent leur nom : invisible pour les utilisateurs, et le renommer toucherait tout le dépôt.
- Alternatives écartées : « Petitpas » (très français mais intraduisible) ; « Cinq » (pour les 5 minutes, mais trop générique et lié à une durée qu'on voudra peut-être changer).

## 2026-12-07 - Boutons de base du testeur : panneau par campagne, stop confirmé, règle d'envoi commune

- Contexte : #27. Le testeur doit pouvoir demander qui écrit, jusqu'à quand, où il en est, faire une pause et arrêter, sans passer par le porteur. Un compte Discord peut participer à plusieurs campagnes, et le bot ne lit pas les messages écrits.
- Décision :
  - un **panneau de boutons par campagne** (deux rangées : ℹ️ ⏰ 📊, puis ⏸/▶️ et 🛑), dont les `customId` portent l'id du testeur. Il remplace le bouton « J'accepte » après l'accord, et suit chaque message de fin de micro-test. Pas sous les questions, qui ont déjà leurs boutons de réponse ;
  - commandes `/aide`, `/pause`, `/reprendre`, `/stop`. `/reprendre` s'ajoute à la liste de la SPEC : plus clair qu'un `/pause` qui basculerait. Une seule campagne en cours : la commande agit tout de suite ; plusieurs : un menu demande laquelle ;
  - **🛑 demande une confirmation, `/stop` non** : un clic de travers serait définitif (un désinscrit n'est pas réinscrit), alors qu'une commande tapée est un geste volontaire. Le message de fin rappelle comment faire supprimer ses réponses ;
  - pause et reprise seulement entre `ACTIVE` et `PAUSED`. La réactivation d'un testeur `INACTIVE` ou `UNREACHABLE` se décidera avec les relances (#26) et l'email de secours (#30) ;
  - un seul état à changer, le statut du testeur, par une mise à jour conditionnelle. Pause : le micro-test en cours peut être fini (décision du 2026-11-27) ;
  - **`core.mayContact(status, kind)`** : la règle commune de tous les envois aux testeurs, par type d'`OutboundMessage`. `isDue` et `send-welcome` s'en servent ; `reminder` (#26), `reply` (#28) et `fallback-email` (#30) devront s'en servir. `OPTED_OUT` n'autorise rien ;
  - dates en **horodatage Discord** (`<t:…:D>`, `<t:…:R>`) : affichées dans le fuseau et la langue du testeur.
- Alternatives écartées : une option `campagne` avec autocomplétion sur chaque commande (plus de code, et le testeur doit taper un nom) ; le panneau sous chaque question (jusqu'à quatre rangées de boutons) ; un bouton Pause qui bascule selon l'état en BDD (un ancien panneau ferait reprendre un testeur en pause) ; des dates écrites à l'heure de Paris (fausses dans un autre fuseau).

## 2026-12-06 - RGPD : suppression réelle des données d'un testeur

- Contexte : #21. Un testeur peut demander la suppression de ses données, au porteur ou à l'équipe de la plateforme (page de confidentialité).
- Décision : on supprime la ligne `Tester`, et la cascade du schéma emporte assignments, réponses, questions au porteur et journal d'envois. Les réponses partent aussi : un texte libre peut contenir des données personnelles. Tableau de bord, résultats et export étant calculés à la volée, ils suivent. Le porteur supprime depuis la matrice du tableau de bord ; l'admin retrouve toutes les participations d'un compte par son id Discord (`/admin?discord=<id>`) et les supprime d'un coup. Toujours une confirmation. Aucune trace de la suppression n'est gardée (un journal avec l'id Discord serait lui-même une donnée personnelle). Les messages déjà reçus sur Discord restent dans la conversation du testeur.
- Alternatives écartées : anonymiser (garder les réponses sous un pseudo « Testeur supprimé ») : les textes libres restent identifiants, et la SPEC demande une suppression ; une suppression « douce » (`deletedAt`) : les données resteraient en base.

## 2026-12-06 - Admin : liste blanche en variable d'environnement, 404 pour les autres

- Contexte : #20. Seuls les deux membres de l'équipe doivent voir les coûts IA de tous les porteurs.
- Décision : `ADMIN_DISCORD_IDS` (ids Discord), vérifié en BDD à chaque rendu par `requireAdmin()`. Un non-admin reçoit une 404, pour ne pas révéler la page. Agrégats en SQL par mois (heure de Paris) et par porteur, coûts gardés en `Decimal`. Les envois échoués n'affichent ni pseudo ni email de testeur.
- Alternatives écartées : un rôle `ADMIN` sur `User` (migration, et une interface pour le donner, pour deux personnes) ; une 403 (confirme que la page existe).

## 2026-12-06 - Quotas : ce qui compte, et quand c'est vérifié

- Contexte : #19. Les limites de `core.PLAN_LIMITS` (campagnes actives, testeurs par campagne, générations IA par mois) doivent être appliquées côté serveur, sans surprise pour le porteur.
- Décision :
  - **campagnes actives** = `ACTIVE` + `PAUSED` : une pause ne libère pas de place (sinon on jonglerait entre pause et reprise). Seul le lancement est vérifié, porteur verrouillé (`FOR UPDATE` sur `User`). Les brouillons sont illimités ;
  - **testeurs** : tous sauf les désinscrits (`OPTED_OUT`). Vérifié avant l'ajout au serveur commun, puis à la création du testeur, campagne verrouillée ;
  - **opérations IA** : « Générer » et « Découper » comptent tous les deux. Une opération = un clic : ses appels (premier + nouvelle tentative) partagent `AiUsage.operationId` (#64), on compte les ids distincts. Une opération ratée compte (elle a été facturée). Mois calendaire à l'heure de Paris. Vérifié avant l'appel sans verrou : deux clics simultanés peuvent dépasser d'une opération, accepté ;
  - passer de Pro à Gratuit ne coupe rien : seules les nouvelles actions au-delà de la limite sont refusées ;
  - action refusée : message, et lien vers Mon offre pour un porteur Gratuit seulement.
- Alternatives écartées : compter chaque appel `AiUsage` (une nouvelle tentative automatique aurait coûté une génération de plus au porteur) ; limiter aussi les brouillons (ils ne coûtent rien).

## 2026-12-05 - Stripe : le webhook relit l'abonnement, idempotent sans table d'événements

- Contexte : #18. Stripe peut renvoyer un même événement plusieurs fois et dans le désordre ; un webhook rejoué ne doit avoir aucun effet de bord.
- Décision :
  - pour chaque événement d'abonnement, le serveur **relit l'abonnement chez Stripe** et recopie son état (`core.syncedPlan`) au lieu d'appliquer le contenu de l'événement. Rejeu et désordre aboutissent au même état ; pas besoin de garder les ids d'événements traités (donc pas de migration) ;
  - `past_due` garde Pro (Stripe relance le paiement), tout statut terminal donne Gratuit ; un ancien abonnement annulé ne fait pas repasser en Gratuit un porteur qui a souscrit de nouveau ;
  - signature vérifiée sur le corps brut, 400 sinon ; 500 en cas d'échec du traitement pour que Stripe réessaie ;
  - le prix affiché est lu chez Stripe, jamais écrit en dur ; `STRIPE_API=fake` pour les tests E2E, de vraies signatures dans les tests du webhook.
- Alternatives écartées : une table des événements déjà traités (migration, et ne règle pas le désordre) ; appliquer `event.data.object` tel quel (un vieil événement rejoué pourrait écraser un état plus récent) ; couper Pro dès `past_due` (perte d'accès pour un simple échec de carte).

## 2026-12-05 - Page web de secours : tout le micro-test d'un coup, même fin que le chat

- Contexte : #17. La page `/t/<jeton>` doit enregistrer les réponses et terminer le micro-test « comme le chat », alors que le site et le bot sont deux programmes.
- Décision :
  - **`planNextAssignment` passe du bot à `@microbeta/db`** (qui dépend désormais de `core`) : le site et le bot terminent un micro-test et planifient le suivant avec le même code. Côté bot, l'ancien fichier ré-exporte la fonction (aucun appelant modifié) ;
  - la page envoie **toutes les réponses manquantes d'un coup, tout ou rien** : une erreur, et rien n'est enregistré (le testeur corrige et renvoie). Même verrou que le bot (`FOR UPDATE` sur l'assignment) : Discord et la page web ne peuvent pas terminer le micro-test deux fois ;
  - **reprise** : une question déjà répondue (dans Discord) est affichée avec sa réponse, en lecture seule, et jamais remplacée (`skipDuplicates`) ;
  - une question modifiée pendant la saisie (version différente) : rien n'est enregistré, la page se recharge avec la version à jour ;
  - jeton invalide pour une raison quelconque (expiré, modifié, autre secret, assignment d'un autre testeur) : un seul message, sans détail.
- Alternatives écartées : recopier la planification dans le site (deux codes qui divergeraient) ; une question par page comme dans le chat (lent sur mobile, et la page sert justement aux micro-tests longs) ; enregistrer les réponses valides et signaler les autres (micro-test à moitié rempli, plus dur à reprendre).

## 2026-12-05 - Boîte de réception : une réponse, une tâche

- Contexte : #16. Répondre doit passer la question en `ANSWERED` et envoyer **exactement une** tâche `reply`, même avec un double clic ou deux onglets.
- Décision : mise à jour conditionnelle (`status = OPEN` et campagne du porteur) ; seule la requête qui a fait passer la question en `ANSWERED` envoie la tâche (clé anti-doublon `reply:<id>` en seconde barrière). Si pg-boss refuse la tâche, la question repasse en `OPEN` et le porteur voit une erreur : pas de question « répondue » dont la réponse ne partira jamais. Le site ne vérifie pas le statut du testeur (le bot le fait au moment d'envoyer) mais prévient le porteur quand le testeur s'est désinscrit.
- Alternatives écartées : envoyer la tâche avant la mise à jour (deux tâches possibles en cas de double clic) ; une transaction qui englobe l'envoi de la tâche (pg-boss utilise sa propre connexion).

## 2026-12-05 - Export CSV pour Excel en français, formules neutralisées

- Contexte : #15. Les porteurs ouvriront le fichier dans Excel (souvent en français) ; les réponses libres sont écrites par des testeurs.
- Décision :
  - **BOM UTF-8 + séparateur `;` + CRLF** : Excel en français lit alors les accents et les colonnes sans assistant d'import ;
  - **injection de formule** : une cellule texte qui commence par `=`, `+`, `-`, `@`, une tabulation ou un retour chariot est préfixée d'une apostrophe (OWASP). Les nombres (notes) restent des nombres ;
  - la question exportée est **celle posée** (`questionSnapshot`, avec sa version), comme dans l'onglet Réponses ; plusieurs choix dans une cellule, séparés par « | » ; questions passées : réponse vide et colonne « Passée » ;
  - l'**email des testeurs n'est pas exporté** (minimisation : le porteur n'en a pas besoin pour analyser).
- Alternatives écartées : virgule comme séparateur (une seule colonne dans Excel en français) ; fichier `.xlsx` (dépendance lourde pour un besoin couvert par le CSV) ; une colonne par question (illisible avec des versions et des questions facultatives).

## 2026-12-05 - Réponses agrégées par version de la question posée

- Contexte : #14. Le corpus reste modifiable pendant la campagne ; une question peut changer d'énoncé ou de choix après avoir reçu des réponses (SPEC, risque n° 5).
- Décision :
  - l'agrégation lit la **copie de la question** gardée dans chaque réponse (`questionSnapshot`), pas la question actuelle, et **sépare les versions** : chaque version a sa propre répartition, avec ses propres choix et son énoncé d'époque. La version actuelle d'abord ;
  - une valeur hors des choix de sa version (donnée ancienne) est montrée à la fin plutôt que perdue ; une réponse à la copie illisible est ignorée ;
  - les pourcentages se calculent sur les réponses avec une valeur (les questions passées sont comptées à part) ; MULTI : sur le nombre de répondants (la somme dépasse 100 %) ;
  - couleurs oui/non validées par script (indigo / rose), les autres graphiques en une seule série primaire.
- Alternatives écartées : agréger toutes les versions ensemble (statistiques qui mélangent deux questions différentes) ; n'afficher que la dernière version (réponses anciennes invisibles) ; fusionner les versions qui ne diffèrent que par l'énoncé (règle floue, difficile à expliquer au porteur).

## 2026-12-05 - Tableau de bord : « en retard » calculé, taux sans les désinscrits, rafraîchi toutes les 30 s

- Contexte : #13. La SPEC demande de voir, par testeur, le micro-test en cours, en retard, inactif, injoignable ou désinscrit, avec un taux de complétion, mis à jour en continu.
- Décision :
  - **« En retard » n'est pas un statut en base** : un micro-test envoyé (`SENT` ou `IN_PROGRESS`) est en retard quand la première relance est due (`reminder1Hours` après l'envoi), calculé par `core.isLate`. Pas de colonne à tenir à jour, et le réglage du rythme s'applique tout de suite ;
  - **taux de complétion** = micro-tests actifs terminés / (testeurs × micro-tests actifs), **désinscrits exclus** ; inactifs et injoignables comptés, pour que le taux reflète le vrai problème ;
  - **rafraîchissement par `router.refresh()` toutes les 30 s**, seulement quand l'onglet est visible ; pas de WebSocket ni de temps réel ;
  - la page d'une campagne s'ouvre sur le tableau de bord.
- Alternatives écartées : un statut `LATE` en base mis à jour par le bot (état en double, à resynchroniser) ; compter les désinscrits (le taux baisserait sans que le porteur puisse rien y faire) ; Server-Sent Events (un serveur à garder ouvert sur Vercel pour un gain faible à 30 s).

## 2026-12-05 - Lien d'invitation testeur : OAuth à part, ajout au serveur par le site

- Contexte : #12. Le testeur n'a pas de compte ; il faut son id Discord et son accord pour l'ajouter au serveur commun (`guilds.join`), ce qui demande son jeton d'accès Discord.
- Décision :
  - **OAuth testeur manuel**, séparé d'Auth.js (qui créerait un `User` porteur). Même application Discord, second redirect `/join/callback` ;
  - le jeton d'accès vit seulement dans un **cookie chiffré** (JWE A256GCM, clé dérivée d'`AUTH_SECRET`, 15 min, chemin `/join`), effacé dès l'accord ou le refus. Jamais en base ;
  - **le site ajoute le testeur au serveur commun** au moment de l'accord, avec le jeton du bot (`DISCORD_BOT_TOKEN`, côté serveur seulement). Le confier au bot obligerait à mettre le jeton du testeur dans une tâche pg-boss, donc en base. Échec de l'ajout : rien n'est créé ;
  - le site envoie `send-welcome` avec un pg-boss **sans supervision ni planification** (`createSenderBoss`) : le bot reste seul à traiter les tâches ;
  - on garde la décision du #23 : le `Tester` est créé en `INVITED` sans `consentAt` ; l'accord formel est le bouton Discord. Un testeur désinscrit (`OPTED_OUT`) n'est pas réinscrit par le lien ;
  - `DISCORD_API=fake` simule Discord pour les tests E2E, comme `AI_PROVIDER=fake`.
- Alternatives écartées : un second fournisseur Auth.js (session porteur créée pour un testeur) ; un cookie seulement signé (jeton lisible) ; l'ajout au serveur par le bot via une tâche (jeton du testeur en base) ; `consentAt` posé par la page web (deux chemins pour l'accord).

## 2026-12-05 - Cycle de vie d'une campagne et vérifications de lancement

- Contexte : #11 demande de lancer, mettre en pause et reprendre une campagne, sans pouvoir lancer une campagne invalide.
- Décision :
  - quatre actions, `launch`, `pause`, `resume`, `finish`, et une table de transitions dans `core` (`nextCampaignStatus`). **`DONE` est définitif** : on ne relance pas une campagne terminée (ses testeurs ont pu être prévenus de la fin) ;
  - lancer exige au moins un micro-test, chacun avec au moins une question, aucune question vide, et une date limite à venir. La vérification se fait dans la transaction qui change le statut, campagne verrouillée ;
  - le rythme reste modifiable jusqu'à la fin de la campagne ; un changement ne recalcule pas les assignments déjà planifiés (pas de surprise pour un testeur qui attend un micro-test à une date donnée) ;
  - lancer et terminer demandent une confirmation ; pause et reprise sont immédiates (réversibles).
- Alternatives écartées : permettre de rouvrir une campagne terminée (états flous pour le bot et les testeurs) ; recalculer les dates planifiées à chaque changement de rythme (envois en rafale si on raccourcit le délai).

## 2026-12-05 - Découpage par l'IA : elle range les questions, elle ne les réécrit pas

- Contexte : #10 demande de découper le corpus en micro-tests de 3 à 5 questions, sans perdre de question. Un modèle qui réécrit tout peut en oublier, en fusionner ou les reformuler en douce ; et une question déjà posée ne doit pas changer de micro-test.
- Décision :
  - le modèle reçoit les questions avec une référence courte (`q1`, `q2`…) et renvoie des micro-tests (titre, consignes, durée) qui **citent ces références**. Les questions sont déplacées telles quelles (même id, même version). `core.checkSplit` vérifie le découpage exact, pour la réponse de l'IA comme avant d'enregistrer ;
  - seuls les micro-tests **sans aucun assignment** sont découpés ; ceux déjà attribués à un testeur restent en tête du corpus, inchangés ;
  - deux temps : proposition (rien n'est enregistré, fenêtre avant / après), puis application, où le serveur revérifie tout et refuse si le corpus a changé entre-temps.
- Alternatives écartées : laisser l'IA réécrire le corpus (questions perdues ou modifiées, impossible à vérifier simplement) ; enregistrer la proposition en base comme brouillon séparé (une table de plus, une PR de schéma, pour un écran qui tient en mémoire) ; découper aussi les micro-tests déjà envoyés (les réponses existantes seraient rattachées au mauvais micro-test).

## 2026-12-05 - IA gratuite : Groq par défaut, Gemini en option, Claude seulement avec une clé payante

- Contexte : l'école ne peut pas fournir de clé Anthropic (les 300 € de crédits prévus n'existent pas), et l'API Claude n'a pas d'offre gratuite. La génération du corpus (#9) doit fonctionner sans rien payer.
- Décision :
  - **`AI_PROVIDER` choisit le fournisseur** : `groq` (défaut), `gemini`, `anthropic` (si un jour on a une clé), `fake` (tests). `AI_GENERATE_MODEL` choisit le modèle du fournisseur ;
  - Groq et Gemini passent par **un seul `OpenAiCompatibleProvider`** (SDK `openai`, `baseURL` propre à chacun), avec une sortie JSON imposée par un schéma strict (`response_format: json_schema`, généré par `zodResponseFormat`). Comme pour Claude, on analyse la réponse nous-mêmes avec Zod pour ne jamais perdre l'usage d'un appel ;
  - **Groq par défaut, modèle `openai/gpt-oss-120b`** : offre gratuite sans carte bancaire, mode strict du schéma JSON pris en charge, très rapide. Limites relevées le 2026-12-05 : 30 requêtes/min, 1 000/jour, **8 000 tokens/min**, d'où une sortie plafonnée à 6 000 tokens ;
  - **Gemini en option, modèle `gemini-3.8-flash`** (`GEMINI_API_KEY`, Google AI Studio). Réservé au développement et au banc d'essai : les conditions de l'offre gratuite (en vigueur depuis le 2026-03-23) autorisent Google à utiliser les données envoyées pour améliorer ses produits, et **interdisent l'offre gratuite pour une application utilisée par des personnes de l'UE, du Royaume-Uni ou de Suisse**. Donc pas de Gemini gratuit pour les vrais porteurs ;
  - les modèles gratuits ont un prix de 0 dans `pricing.ts` : `AiUsage` garde les tokens (utiles pour les quotas), avec un coût réel de 0 $ ;
  - clé absente ou quota du fournisseur dépassé (429) : erreur `unavailable`, sans nouvelle tentative.
- Alternatives écartées :
  - Mistral : l'offre gratuite n'a plus d'accès à l'API depuis novembre 2026 ;
  - un SDK par fournisseur (`groq-sdk`, `@google/genai`) : deux intégrations à maintenir pour la même API compatible OpenAI ;
  - supprimer `AnthropicProvider` : il ne coûte rien à garder et reste le choix de la SPEC si on obtient des crédits.
- À vérifier : la politique de Groq sur la conservation des données de l'offre gratuite, avant les campagnes avec de vrais porteurs.

## 2026-12-02 - Génération du corpus : `packages/ai`, Haiku 5.5, sortie structurée, une seule nouvelle tentative

- Contexte : issue #9. Le porteur génère un brouillon de corpus à partir de la description du produit. Chaque appel IA doit être enregistré (`AiUsage`), la clé API ne doit jamais atteindre le navigateur, et la couche IA doit permettre de changer de fournisseur.
- Décision :
  - **`packages/ai`** porte une interface `AiProvider` (`generate(request) → { output, usage }`). `AnthropicProvider` (SDK `@anthropic-ai/sdk` 1.16) est la seule implémentation réelle ; `FakeProvider` renvoie un corpus fixe, activé par `AI_PROVIDER=fake` (tests E2E, développement sans clé) ;
  - **modèle `claude-haiku-5-5` par défaut**, réglable par `AI_GENERATE_MODEL` (parmi les modèles dont le prix est connu). Le choix définitif se fera avec le banc d'essai Haiku / Sonnet (#32). Réflexion adaptative, effort `medium` explicite ;
  - **sortie JSON structurée** (`output_config.format`, schéma généré par `zodOutputFormat`), appelée avec `messages.create` et analysée par nous : `messages.parse()` lève une erreur sur une sortie hors schéma, et l'usage de cet appel, pourtant facturé, serait perdu ;
  - le schéma demandé au modèle n'a pas de bornes ; les règles de l'éditeur (`core.parseMicroTestInput`, `core.parseQuestionInput`) et les bornes du corpus (2 à 6 micro-tests, 3 à 5 questions chacun) sont vérifiées ensuite, avec des erreurs précises (« Micro-test 2, question 3 : deux choix identiques ») ;
  - réponse invalide, coupée (`max_tokens`) ou refusée (`refusal`) : **une seule nouvelle tentative**, la liste des erreurs ajoutée à la demande. Deux échecs : `AiGenerationError` avec un code (`invalidOutput`, `refused`, `unavailable`) que le site traduit. Service indisponible : pas de nouvelle tentative de notre part (le SDK en fait déjà deux) ;
  - **chaque appel facturé, réussi ou non, écrit une ligne `AiUsage`**, avec un coût calculé par la table de prix de `packages/ai/src/pricing.ts` (Haiku 5.5 : 0,10 $ / 0,50 $ par million de tokens, tarif long contexte au-delà de 100 000 tokens d'entrée). Un modèle sans prix connu lève une erreur plutôt qu'un coût faux ;
  - le brouillon est une suite de micro-tests enregistrés dans le corpus, modifiables dans l'éditeur. La génération n'est proposée que sur un **corpus vide** ; l'enregistrement verrouille la campagne et revérifie qu'il est vide (deux générations simultanées n'en enregistrent qu'une) ;
  - côté site, `server/generation.ts` importe `server-only`. Les tests Vitest remplacent ce paquet par un module vide (`test/server-only.ts`). Un test E2E vérifie que le code envoyé au navigateur ne contient pas le client IA ;
  - la description du produit est placée entre balises, et le prompt système demande de n'y suivre aucune instruction ;
  - `maxDuration = 120` sur la page Corpus : une génération peut durer une minute.
- Alternatives écartées :
  - `messages.parse()` : plus court, mais perd l'usage d'un appel raté ;
  - des bornes (`min`, `max`) dans le schéma envoyé : l'API n'en accepte pas toutes, et le SDK les retirerait pour les vérifier lui-même, sans message utilisable pour la nouvelle tentative ;
  - le repli automatique côté serveur (`fallbacks`) en cas de refus : indisponible pour Haiku 5.5. À ajouter si le banc d'essai choisit Sonnet 5.5 ;
  - générer en arrière-plan avec pg-boss : un délai d'une minute reste acceptable dans une server action, et le bot n'a pas à connaître l'IA.

## 2026-12-02 - Éditeur de questions : limites du bot, versions, type verrouillé, banque dans le code

- Contexte : issue #8. Le porteur crée et modifie les questions des 5 types, y compris dans un micro-test déjà envoyé. Le bot affiche les questions avec des boutons et des menus Discord, et refuse un clic dont la version ne correspond plus (#25).
- Décision :
  - **validation dans `core.parseQuestionInput`** avec les limites d'affichage du bot, pour que rien ne soit tronqué dans Discord : énoncé 500 caractères, **SINGLE et MULTI de 2 à 25 choix** (menu Discord), 80 caractères par choix (libellé de bouton), sans doublon (casse ignorée). Choix vides ignorés, `options` à `NULL` pour les autres types ;
  - **version** (`core.nextQuestionVersion`) : +1 à chaque modification effective (type, énoncé, choix et leur ordre, obligatoire) **si le micro-test a déjà été envoyé** à au moins un testeur ; inchangée sinon, ou si rien ne change ;
  - **type verrouillé dès qu'une question a des réponses** : sinon les statistiques (#14) mélangeraient des notes et des textes. Pour changer de type : supprimer (archivage) puis recréer ;
  - supprimer **archive** une question qui a des réponses (la FK `Answer → Question` l'impose), l'efface sinon. Verrou `FOR UPDATE` sur la question avant le comptage, comme pour les micro-tests ;
  - **banque de questions types dans le code** : `packages/i18n/src/question-bank.ts` (textes français), validée par un test avec `parseQuestionInput`. La table `QuestionTemplate` n'est plus lue (le seed de démo la remplit toujours) : à retirer dans une PR de schéma, ou à réutiliser si l'admin doit un jour éditer la banque. Une question insérée est une copie ;
  - NPS de la banque en **choix unique de 0 à 10** (11 choix, donc un menu dans Discord) : le type RATING ne va que de 1 à 5 ;
  - glisser-déposer et confirmation de suppression mis en commun (`components/sortable-list.tsx`, `components/remove-dialog.tsx`) pour le corpus et les questions ; annonces lecteur d'écran dans `web.ui.dnd` ;
  - délai des assertions E2E porté à 10 s partout : premières réponses lentes juste après un build (CI) ou pendant que `next dev` compile une route (local).
- Pour la piste bot : les limites de `core.QUESTION_LIMITS` reprennent `PROMPT_MAX` et `OPTION_MAX` de `apps/bot/src/microtest/message.ts`. Le bot pourrait importer celles de `core` pour qu'elles ne divergent pas.
- Alternatives écartées :
  - la banque en BDD avec un script de synchronisation à chaque déploiement : une étape de plus au déploiement, et des textes hors de `packages/i18n` ;
  - incrémenter la version à chaque modification, même avant tout envoi : des numéros qui ne veulent rien dire pour le porteur ;
  - autoriser le changement de type avec des réponses, en comptant sur `questionSnapshot` : chaque statistique devrait alors trier les réponses par type et version.

## 2026-12-02 - Éditeur de micro-tests : archivage, ordre, glisser-déposer accessible

- Contexte : issue #7. Le porteur ajoute, modifie, supprime et réordonne les micro-tests d'une campagne, y compris pendant qu'elle tourne. Le bot envoie le premier micro-test actif sans assignment, par `position` (#24, #25).
- Décision :
  - **supprimer archive dès qu'un assignment existe**, envoyé **ou seulement planifié** (`core.removalMode`). La clé étrangère `Assignment → MicroTest` interdit de toute façon la suppression, et le scheduler passe l'assignment planifié en `SKIPPED`. Sans assignment, le micro-test est effacé avec ses questions ;
  - la suppression **verrouille la ligne du micro-test** (`FOR UPDATE`) avant de compter les assignments : si le bot en crée un au même moment, on l'attend, on le compte, et on archive ;
  - **réordonner renumérote les micro-tests actifs** (0, 1, 2…) dans une transaction. La liste envoyée doit contenir exactement les micro-tests actifs (`core.reorderedPositions`) : un onglet resté ouvert pendant un ajout ou une suppression ne peut pas écraser l'ordre. Les archivés gardent leur position, ignorée partout ;
  - un micro-test archivé ne se modifie plus ; pas de restauration dans le MVP ;
  - routes `/app/campaigns/[id]` → `/app/campaigns/[id]/corpus`, avec un layout de campagne (en-tête, onglets). La campagne d'un autre porteur donne une **404**, comme une campagne inexistante ;
  - **glisser-déposer avec `@dnd-kit/core` 6 + `@dnd-kit/sortable`** : poignée dédiée, souris, tactile et clavier. Annonces pour lecteurs d'écran en français ; le survol de sa propre place, signalé par dnd-kit dès la prise, n'est pas annoncé (le lecteur dirait « déplacé » au lieu de « saisi »). `DndContext` reçoit un `id` issu de `useId()`, sinon ses attributs ARIA diffèrent entre serveur et navigateur (erreur d'hydratation) ;
  - l'ordre affiché change tout de suite ; si le serveur refuse, notification et rechargement.
- Alternatives écartées :
  - `@dnd-kit/react` (0.x) : API encore en évolution ;
  - des boutons « monter / descendre » seuls : moins naturel à la souris, alors que dnd-kit gère déjà le clavier ;
  - effacer un micro-test seulement planifié en passant d'abord ses assignments en `SKIPPED` : on perdrait la trace de ce qui était prévu, pour un gain nul (il est archivé et n'est plus envoyé) ;
  - une contrainte unique sur `(campaignId, position)` : elle compliquerait la renumérotation (collisions temporaires) sans protéger de rien que la transaction ne couvre déjà.

## 2026-12-02 - Campagnes : validation dans core, code d'invitation, E2E connectés

- Contexte : issue #6. Le porteur crée une campagne en brouillon ; il faut un `inviteCode` unique (lien `/join/[inviteCode]`, #12) et des erreurs de validation par champ.
- Décision :
  - **validation dans `packages/core`** (`parseCampaignInput`, Zod) : codes d'erreur par champ (`required`, `tooShort`, `tooLong`, `invalidUrl`, `invalidDate`, `pastDate`), traduits par le site, comme `parseAnswer` ;
  - limites : nom 100 caractères, description 20 à 5 000 (elle sert à la génération IA), lien `http(s)` avec un nom de domaine, message d'accueil 1 000 (il entre dans un message Discord) ;
  - **date limite = fin du jour choisi à Paris** (23:59:59 `Europe/Paris`, heure d'été comprise), stockée en UTC. Aujourd'hui est accepté, une date passée non ;
  - **`inviteCode`** : `XXXX-XXXX` sur 30 symboles sans caractères ambigus (ni 0/O, 1/I/L, U), tirage cryptographique sans biais du modulo. La contrainte unique de la BDD tranche : en cas de collision, un nouveau code est tiré (5 essais) ;
  - le formulaire n'utilise pas la validation du navigateur (`noValidate`) : une seule source de règles et de messages, celle du serveur ;
  - routes `/app/campaigns` et `/app/campaigns/new` ; `/app` redirige vers la liste ;
  - **tests E2E connectés** : le serveur E2E tourne sur `TEST_DATABASE_URL` avec un `AUTH_SECRET` connu des tests. La fixture `owner` crée un `User` et pose un cookie de session signé par `encode` d'Auth.js. Le port E2E par défaut passe à 3100, et le serveur E2E reçoit son propre `AUTH_URL` (Auth.js construit ses redirections à partir de cette variable).
- Alternatives écartées :
  - un code dérivé de l'id ou du nom de la campagne : devinable, alors que le lien d'invitation donne accès à la campagne ;
  - vérifier l'unicité par une lecture avant l'insertion : deux créations simultanées passeraient toutes les deux ;
  - simuler la connexion Discord dans les E2E (faux serveur OAuth) : beaucoup plus lourd, pour tester du code d'Auth.js plutôt que le nôtre ;
  - garder le port 3000 pour les E2E : ils réutilisaient le `pnpm dev` du développeur, branché sur la base de dev avec un autre secret.

## 2026-12-02 - Design system : shadcn/ui (Radix), palette par défaut, pas de mode sombre

- Contexte : issue #1. `docs/design.md` proposait des valeurs « à valider », avec quatre TODO (direction visuelle, nom et logo, bot, mode sombre).
- Décision :
  - shadcn/ui 4 avec la base **Radix**, Tailwind v4. Les tokens de `design.md` sont des variables CSS dans `apps/web/src/app/globals.css`, utilisables en classes Tailwind (`bg-primary`, `text-muted-foreground`, `bg-success/10`) ;
  - la palette indigo proposée est **appliquée telle quelle** ; elle reste ajustable dans #49 sans toucher aux composants ;
  - **pas de mode sombre dans le MVP** : une seule palette à tester, et aucun porteur ne l'a demandé ;
  - `--muted` garde son sens shadcn (fond discret) ; le gris « désinscrit » s'appelle `--neutral` ;
  - Toast = **Sonner** (c'est ce que shadcn/ui fournit désormais) ;
  - `StatusBadge` affiche couleur, icône et libellé ; la correspondance statut → affichage est une fonction pure testée ;
  - le code généré par shadcn est relu : textes anglais passés par l'i18n, import `cn` corrigé (le CLI importait un paquet npm `cn` sans rapport), thème clair fixe ;
  - la page `/design` est publique : elle ne montre que des exemples, et sert de référence à l'équipe ;
  - nom du produit, logo, nom et avatar du bot, confirmation de la direction visuelle : issue #49.
- Alternatives écartées :
  - la base Base UI (défaut du CLI) : moins d'exemples et de composants tiers que Radix pour l'instant ;
  - un mode sombre dès le MVP : deux fois plus de vérifications de contraste pour les graphiques et les statuts ;
  - garder la couleur du token pour le texte des badges : `#16A34A` sur fond clair est sous le contraste AA en 12 px.

## 2026-12-02 - Connexion porteur : Auth.js v5 en sessions JWT, sans adapter Prisma

- Contexte : issue #5. L'issue prévoyait l'adapter Prisma, et la décision du 2026-11-24 laissait ouverte la question des tables Auth.js. Notre `User` (`discordId`, `avatarUrl`) n'a pas le format attendu par l'adapter (`emailVerified`, `image`, tables `Account`, `Session`, `VerificationToken`).
- Décision :
  - `next-auth@5.0.0-beta.32` (version fixée : la v5 est encore en bêta, mais c'est la seule compatible avec Next 16), provider Discord, scopes `identify email` ;
  - **sessions JWT** dans un cookie chiffré avec `AUTH_SECRET`, **sans adapter** : aucun changement de schéma. À la connexion, le callback `profile` du provider crée ou met à jour le `User` par `discordId` (`upsertOwner`), et `token.sub` contient **notre** id de `User` ;
  - profil Discord vers `User` par `core.ownerFromDiscordProfile` : nom affiché sinon pseudo, email gardé seulement s'il est vérifié, URL de l'avatar (avatar par défaut de Discord sinon). Nom, email et avatar sont réécrits à chaque connexion ;
  - **deux niveaux de contrôle**, comme le recommande Next 16 : `src/proxy.ts` (ex-`middleware`) fait un contrôle optimiste sur le cookie, sans BDD, et redirige `/app/...` vers `/connexion?callbackUrl=…`. Ensuite `requireOwner()` (`src/server/session.ts`) relit le `User` en BDD à chaque rendu : la session d'un compte supprimé ne donne plus accès à rien ;
  - **toute lecture de données porteur prend l'id du porteur et filtre dessus** (`src/server/campaigns.ts`) : `getOwnerCampaign(ownerId, id)` renvoie `null` pour la campagne d'un autre, comme pour une campagne inexistante ;
  - `callbackUrl` n'accepte qu'un chemin interne (`safeCallbackPath`), pour que la page de connexion ne serve pas de redirection vers un autre site ;
  - `auth.config.ts` (sans BDD, utilisé par le proxy) est séparé de `auth.ts` (avec le provider et l'upsert) ;
  - le site passe dans `apps/web/src/` : Vitest ne cherche les tests que dans `{apps,packages}/*/src/**` ;
  - `next.config.ts` charge le `.env` de la racine du monorepo (`process.loadEnvFile`, sans écraser les variables déjà définies). Sur Vercel, le fichier n'existe pas et rien ne change.
- Alternatives écartées :
  - l'adapter Prisma : trois tables et des champs `User` en plus, une PR de schéma à part, pour une révocation des sessions côté serveur dont le MVP n'a pas besoin. On pourra l'ajouter plus tard sans changer les pages, qui passent toutes par `requireOwner()` ;
  - Better Auth, qui reprend Auth.js : la SPEC et l'équipe partent sur Auth.js, et la v5 fait ce qu'il faut ici ;
  - un contrôle dans le proxy seulement : le cookie ne prouve pas que le compte existe encore, et Next déconseille d'y lire la BDD.

## 2026-11-27 - Réponses dans la conversation : question passée, pause, version, micro-tests archivés

- Contexte : issue #25. Le testeur répond question par question avec des boutons, des menus et une fenêtre de saisie. Le corpus peut changer pendant la campagne, et la page web (#17) écrira dans la même table `Answer`.
- Décision :
  - **une question facultative passée crée une `Answer` dont `value` vaut `null`**. La question suivante est la première question active sans `Answer`, ce qui résiste aux réponses venues du web et aux questions ajoutées ou archivées. Contrat pour #14, #15 et #17 : ignorer `null` dans les statistiques, case vide dans le CSV, `null` pour une question facultative laissée vide sur la page web ;
  - **un testeur en pause peut finir le micro-test en cours** : la pause bloque seulement les envois suivants. Après `/stop` (`OPTED_OUT`), les réponses sont refusées ;
  - **le `customId` porte la version de la question** : si le porteur la modifie entre l'envoi et le clic, rien n'est enregistré et la version à jour est reposée. Sinon la réponse serait enregistrée avec une copie de la question qui ne correspond pas à ce que le testeur a vu ;
  - les choix voyagent par leur numéro (limite de 100 caractères des `customId`), traduit en texte avec `core.questionOptions`, la même liste que celle affichée. `Answer.value` garde le texte du choix ;
  - un choix unique a un bouton par choix jusqu'à 5 choix, au-delà un menu de sélection ;
  - chaque question suivante part dans un nouveau message privé (par le `DmSender`, comme l'intro), et l'ancien perd ses boutons et rappelle la réponse ;
  - `recordAnswer` verrouille l'assignment (`SELECT … FOR UPDATE`) : deux réponses simultanées ne peuvent pas laisser le micro-test ouvert ;
  - un assignment `SCHEDULED` dont le micro-test est archivé passe `SKIPPED` au tick suivant, et le micro-test suivant est planifié à la même date. Sinon le testeur ne recevrait plus rien ;
  - le micro-test suivant est le premier micro-test actif sans assignment pour ce testeur (pas « position + 1 ») : un micro-test ajouté en cours de campagne est envoyé aussi.
- Alternatives écartées :
  - pas d'`Answer` pour une question passée, et suivre la progression avec `currentQuestionIdx` seul : on se tromperait de question dès que le corpus change ou qu'une réponse arrive du web ;
  - un seul message modifié à chaque question : on perd l'historique des réponses dans la conversation ;
  - envoyer la question suivante en suite de l'interaction (`followUp`) : Discord l'affiche comme une réponse au message précédent, avec un aperçu qui répète la question d'avant (vu au test manuel) ;
  - lire les messages écrits (« 3 » tapé en privé) : il faudrait l'intent `DirectMessages` et deviner à quelle question le message répond. La SPEC exclut la compréhension des messages libres ;
  - `deferUpdate` avant chaque traitement : impossible pour le bouton qui ouvre la fenêtre de saisie, et inutile pour un traitement de quelques requêtes.

## 2026-11-27 - Envoi des micro-tests : règle d'envoi, testeur injoignable, lien signé vers le web

- Contexte : issue #24. Le scheduler tourne chaque minute et doit savoir quels micro-tests envoyer. Le message contient un lien vers la page web testeur `/t/[token]`, que le site (#17) devra vérifier.
- Décision :
  - la règle d'envoi est `core.isDue` : assignment `SCHEDULED` arrivé à échéance, testeur `ACTIVE` avec `consentAt`, campagne `ACTIVE`, micro-test non archivé. **Rien ne part après la date limite de la campagne**. La requête du scheduler reprend ces conditions (sinon des assignments en attente pour des testeurs en pause rempliraient chaque lot de 100), et `send-microtest` les revérifie au moment d'envoyer ;
  - `send-microtest` envoie un seul message privé : intro, première question, bouton « Répondre sur le web ». Les boutons de réponse arrivent avec #25 ;
  - messages privés fermés : le testeur passe **`UNREACHABLE` dès #24**, sinon le scheduler réessaierait chaque minute. #30 ajoute l'email de secours ;
  - lien signé : JWT HS256 (bibliothèque `jose`), valable 7 jours, `sub` = testerId, `assignmentId`, `aud` = `tester-link`, secret partagé `TESTER_LINK_SECRET` (32 caractères au moins). `signTesterLink`, `verifyTesterLink` et `testerLinkUrl` sont dans `packages/core`, pour que le bot et le site utilisent le même contrat. La page vérifie ensuite l'état de l'assignment. `TESTER_LINK_SECRET` est facultative pour le bot : sans elle, le bouton est omis ;
  - `packages/core` déclare les types Node (`@types/node`), comme `packages/jobs` : TypeScript 6 ne les inclut plus d'office, et `jose` demande `TextEncoder`.
- Alternatives écartées :
  - laisser l'assignment `SCHEDULED` après un refus de Discord : un essai par minute, sans fin ;
  - marquer l'assignment `SKIPPED` : le testeur resterait `ACTIVE` alors qu'on ne peut plus lui écrire ;
  - un jeton opaque stocké en base : une table de plus, pour un lien qui n'a besoin que d'être signé et de durer quelques jours ;
  - envoyer l'intro et la question en deux messages : un échec entre les deux renverrait l'intro au nouvel essai.

## 2026-11-26 - Accord du testeur uniquement par le bouton Discord

- Contexte : issue #23. Le testeur arrive soit par le lien d'invitation (page web), soit par le serveur du porteur (bouton « Participer »). Il faut un seul point où l'accord est enregistré.
- Décision :
  - `consentAt` n'est renseigné **que** par le clic sur « J'accepte de participer » dans le message privé d'accueil, quelle que soit la voie d'arrivée. La page web du lien d'invitation crée le `Tester` en `INVITED`, sans `consentAt`, puis lance `send-welcome` ;
  - le clic passe le testeur en `ACTIVE` et planifie son premier micro-test, dans une transaction. Une mise à jour conditionnelle (`INVITED` et `consentAt` vide) et la contrainte unique d'`Assignment` garantissent un seul assignment, même en cas de double clic ;
  - `send-welcome` ne renvoie rien si un accueil est déjà enregistré comme envoyé (`OutboundMessage`), si le testeur n'est plus `INVITED` ou si la campagne n'est pas `ACTIVE`. Messages privés fermés : échec enregistré, sans nouvel essai ;
  - le lien de confidentialité du message vaut `${PUBLIC_WEB_URL}/confidentialite`. `PUBLIC_WEB_URL` est facultative : sans elle, le lien est omis et le bot l'indique au démarrage.
- Alternatives écartées :
  - un accord donné sur la page web pour le lien d'invitation : deux chemins à maintenir, et rien ne prouve que le bot peut écrire en privé au testeur ;
  - réutiliser `AUTH_URL` pour les liens : c'est une variable d'Auth.js côté site, que le bot n'a pas sur Railway.

## 2026-11-24 - Bot : intent `Guilds` seul, slash commands globales enregistrées au démarrage

- Contexte : issue #22. Les testeurs utiliseront les commandes en message privé avec le bot, et #29 les utilisera sur le serveur du porteur. La SPEC exige d'éviter les autorisations sensibles (risque n° 3).
- Décision :
  - discord.js 14, avec l'intent `Guilds` seul. Les slash commands et les boutons arrivent par les interactions, qui ne demandent pas d'intent. Aucun intent privilégié ;
  - commandes **globales**, déclarées pour les contextes `Guild` et `BotDM` ;
  - enregistrées à chaque démarrage par un `PUT` qui remplace toute la liste : pas de doublon, et une commande retirée du code disparaît de Discord ;
  - nom et description des commandes dans `packages/i18n`, réponses éphémères ;
  - Discord se connecte avant pg-boss : un token refusé arrête le bot avant qu'il ne prenne des tâches. Sans aucune variable `DISCORD_*`, le bot tourne toujours en pg-boss seul ;
  - arrêt sur SIGINT/SIGTERM : Discord, puis pg-boss, avec une sortie forcée au bout de 15 s.
- Alternatives écartées :
  - des commandes limitées au serveur de test, qui ne marchent pas en message privé ;
  - un script d'enregistrement séparé, qu'il faudrait penser à lancer après chaque changement ;
  - l'intent `MessageContent` pour lire les messages libres, qui est privilégié et hors scope (pas d'IA sur les messages des testeurs).

## 2026-11-24 - Actions GitHub en dernière version majeure, E2E dans le job `check`

- Contexte : issue #4. La CI affichait un avertissement de dépréciation de Node 20. L'issue demandait les actions en v5, mais des versions plus récentes existent.
- Décision :
  - `actions/checkout@v7`, `pnpm/action-setup@v6`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, toutes sur Node 24. `pnpm/action-setup` lit toujours la version de pnpm dans `packageManager` ;
  - Playwright (Chromium seul) tourne dans le job `check`. En CI, il teste le build de production (`next build` puis `next start`), et le rapport est envoyé en artefact en cas d'échec.
- Alternatives écartées :
  - la v5, déjà dépassée ;
  - un job `e2e` à part, qui aurait demandé de changer les checks obligatoires de la protection de `main` ;
  - tester sur `next dev` en CI, ce qui n'est pas ce qui sera déployé.

## 2026-11-24 - pg-boss 12, files `exclusive`, payloads validés deux fois

- Contexte : issue #3. Les tâches (envois, relances) doivent pouvoir être rejouées sans doublon, et le site et le bot doivent être d'accord sur le format des payloads.
- Décision :
  - `packages/jobs` porte le contrat : un schéma Zod par tâche, une `singletonKey` par défaut, `enqueue()` pour le site et `registerWorkers()` pour le bot ;
  - les files sont créées avec la politique `exclusive` : une seule tâche en attente ou en cours par clé ;
  - le payload est validé à l'envoi et à la réception. Une tâche invalide reçue part en `deadletter` (échec définitif, sans relance) ;
  - le bot démarre sans les variables Discord tant que #22 n'est pas fait. `DATABASE_URL` est obligatoire ;
  - chaque tâche a toujours une clé : en `exclusive`, pg-boss traite l'absence de clé comme une clé vide commune à toute la file. Une tâche planifiée plus tard garde sa clé jusqu'à son exécution, donc « relancer maintenant » (#26) devra passer sa propre clé ;
  - `ensureQueues` met à jour les relances des files existantes et refuse de démarrer si une file n'est pas `exclusive` (pg-boss ne permet pas de changer la politique d'une file).
- Alternatives écartées :
  - la politique `standard`, où une `singletonKey` seule ne garantit pas l'unicité ;
  - `stately`, qui accepte une tâche en attente en plus d'une tâche en cours, donc un doublon possible pendant un envoi ;
  - compter uniquement sur la clé : chaque handler relit quand même l'état en BDD avant d'agir.

## 2026-11-24 - Prisma 7, Postgres local sur le port 5433, tests d'intégration séparés

- Contexte : issue #2. Prisma 7 change la configuration (URL dans `prisma.config.ts`, driver adapter, `.env` qui n'est plus chargé tout seul, seed explicite). Le port 5432 est souvent déjà pris par un Postgres installé sur la machine.
- Décision :
  - Prisma 7.10 avec `@prisma/adapter-pg` ; le client est généré dans `packages/db/src/generated/` et n'est pas versionné ;
  - Docker Compose expose Postgres sur le port **5433**, avec deux bases : `microbeta` (dev) et `microbeta_test` ;
  - les tests d'intégration (`*.int.test.ts`, `pnpm test:int`) tournent sur `TEST_DATABASE_URL`, avec un garde-fou qui exige « test » dans le nom de la base ;
  - le seed vide et recrée les données, peut être relancé sans risque, et refuse `NODE_ENV=production` ;
  - pas de tables Auth.js pour l'instant (à trancher dans #5) ;
  - `Answer → Question` et `Assignment → MicroTest` sont en `NO ACTION` et **`DEFERRABLE INITIALLY DEFERRED`** (ajouté à la main dans la migration init, car Prisma ne sait pas l'exprimer). Une question répondue ou un micro-test envoyé ne peut pas être supprimé, on l'archive, ce qui garantit qu'aucune réponse ne se perd. Supprimer une campagne reste possible, parce que le contrôle se fait au commit, après les cascades. Sans le `DEFERRABLE`, Postgres refuse la suppression de la campagne (vérifié par un test d'intégration). Une migration future qui recrée ces FK doit remettre ce `DEFERRABLE`.
- Alternatives écartées :
  - Prisma 6, qui ne serait bientôt plus maintenu ;
  - Drizzle, moins familier, pour un gain faible ici ;
  - le port 5432, en conflit sur la machine de Thibault ;
  - les tests d'intégration dans `pnpm test`, qui le rendraient lent et dépendant de Docker.

## 2026-11-24 - Organisation à deux : board GitHub Projects et pistes

- Contexte : deux développeurs travaillent en parallèle, et il faut savoir qui fait quoi.
- Décision : issues GitHub et board GitHub Projects (À faire / En cours / En review / Fait). Labels `piste:web`, `piste:bot`, `piste:commun`. Le socle commun (scaffold, schéma Prisma, design system) est fait en premier. Ensuite, une piste chacun.
- Alternatives écartées : un fichier `TODO.md` partagé, qui provoque des conflits Git et n'est jamais à jour. Jira, trop lourd pour deux personnes.

## 2026-11-24 - Aucune mention de Claude dans les commits ni les PR

- Contexte : Claude Code ajoute par défaut une ligne de co-auteur.
- Décision : ne jamais ajouter `Co-Authored-By: Claude` ni « Generated with Claude Code ».
- Alternatives écartées : aucune.

## 2026-11-24 - Couche IA qui permet de changer de fournisseur, Claude Haiku 5.5 par défaut

- Contexte : il faut le meilleur compromis entre coût et qualité, et les crédits de l'école ne sont pas encore connus.
- Décision : `packages/ai` cache le fournisseur. Claude Haiku 5.5 pour le découpage. Pour la génération, Haiku 5.5 ou Sonnet 5.5 après un banc d'essai sur 5 vrais produits. Coût estimé : 0,005 à 0,10 $ par corpus.
- Alternatives écartées : se lier à un seul fournisseur, ce qui empêche de profiter des crédits disponibles. Prendre d'emblée le modèle le plus puissant, ce qui coûte trop cher pour un gain non mesuré.

## 2026-11-24 - Offres Gratuit + Pro via Stripe dès le MVP

- Contexte : il faut valider le modèle économique avec de vrais porteurs.
- Décision : Stripe Checkout et portail client. Gratuit (1 campagne, 10 testeurs, 3 générations IA par mois) et Pro (~10 €/mois). Chiffres provisoires.
- Alternatives écartées : paiement par campagne ou packs de crédits, moins prévisibles pour le porteur.

## 2026-11-24 - Connexion : Discord OAuth pour le porteur, pas de compte testeur

- Contexte : il faut le moins de friction possible, et tout le monde est déjà sur Discord.
- Décision : le porteur se connecte avec Discord (Auth.js). Le testeur est identifié par son Discord ID, et par un lien signé pour les pages web.
- Alternatives écartées : email et mot de passe, ou des comptes testeurs, pour plus de friction sans gain dans le MVP.

## 2026-11-24 - Réponses dans la conversation Discord, page web en secours

- Contexte : les questions simples se font bien dans Discord, mais les questions longues et les captures d'écran non.
- Décision : questions posées une par une avec des boutons et des fenêtres de saisie, plus un lien vers une page web. Un seul modèle `Answer` pour les deux.
- Alternatives écartées : Google Forms (API et OAuth du porteur, réponses difficiles à rapatrier), CSV (pénible sur mobile), web seul (moins engageant).

## 2026-11-24 - Arrivée des testeurs avec accord explicite

- Contexte : un bot Discord ne peut écrire qu'aux membres d'un serveur qu'il partage avec eux, et écrire à des gens qui n'ont rien demandé le fait passer pour un spammeur.
- Décision : deux voies, le lien d'invitation (OAuth et `guilds.join` vers notre serveur) et le bot sur le serveur du porteur (bouton « Participer »). Rien n'est envoyé avant l'accord du testeur.
- Alternatives écartées : messages privés envoyés à des membres à partir d'une liste de pseudos, qui expose au bannissement.

## 2026-11-24 - Discord d'abord, WhatsApp en V2

- Contexte : l'API WhatsApp officielle exige une vérification Meta et des messages modèles payants pour les relances. Les bibliothèques non officielles exposent le numéro au bannissement.
- Décision : MVP sur Discord seulement, avec l'email en secours.
- Alternatives écartées : Meta Cloud API dès le MVP (délais de vérification), Baileys (contraire aux conditions de WhatsApp), Twilio (mêmes contraintes et payant).

## 2026-11-24 - Stack : monorepo TypeScript, Next.js, discord.js, pg-boss, Postgres

- Contexte : le bot doit tourner en continu, et à deux il faut une seule langue et des types partagés.
- Décision : pnpm et Turborepo. `apps/web` en Next.js sur Vercel, `apps/bot` en discord.js avec pg-boss sur Railway. PostgreSQL et Prisma. Vitest et Playwright.
- Alternatives écartées : Python (FastAPI) avec React, qui donne deux langues et aucun type partagé. Supabase, inutile puisqu'on a déjà Postgres et Auth.js. Une file Redis/BullMQ, un service de plus alors que pg-boss tourne sur le même Postgres.
