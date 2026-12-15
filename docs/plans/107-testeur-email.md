# #107 — B14 · Testeur par email, sans Discord

## Constat

Un testeur doit passer par Discord : l'inscription (`/join/<code>`), l'accord, l'envoi des micro-tests, les relances et les réponses du porteur sont des messages privés du bot. La page web `/t/<jeton>` sait déjà recueillir les réponses, mais son lien ne part que dans Discord (ou dans l'email de secours, une fois par incident).

## Ce qui change pour le testeur

1. `/join/<code>` propose **« Continuer avec Discord »** (inchangé) ou **« Continuer par email »** (prénom ou pseudo, adresse).
2. Par email : un mail de confirmation mène à **« Ma participation »** (`/participation/<jeton>`), avec le bouton « J'accepte de participer ». Rien d'autre ne part avant ce clic, qui prouve aussi que l'adresse est bien la sienne.
3. Un mail par micro-test, au rythme de la campagne, avec le lien `/t/<jeton>`.
4. Chaque mail porte les options de Discord : où j'en suis, pause, reprendre, poser une question, stop. Elles ouvrent « Ma participation » sur la bonne demande de confirmation.
5. Relances 1 et 2 par mail, puis passage en inactif. Le retour se fait par une réponse ou par « Reprendre ».
6. La réponse du porteur à une question arrive par mail.
7. Fin d'un micro-test : « Micro-test suivant » ouvre le suivant tout de suite, sur le site.

Le canal est choisi à l'inscription et ne change pas.

**Un lien de mail ne change jamais rien tout seul** : certaines messageries ouvrent les liens pour les analyser. Chaque action est un bouton (POST) sur la page.

## Schéma (PR à part)

- `enum TesterChannel { DISCORD, EMAIL }` et `Tester.channel` (défaut `DISCORD`).
- `Tester.discordUserId` facultatif.
- Index unique partiel `(campaignId, email)` pour les testeurs `EMAIL` seulement : deux testeurs Discord peuvent avoir donné la même adresse de secours. Écrit en SQL.
- Contrainte SQL : `DISCORD` a un `discordUserId`, `EMAIL` a un `email` et pas de `discordUserId`.

Les types de messages (`OutboundKind`) et `TesterSource` ne changent pas : un testeur par email vient du lien d'invitation, et reçoit les mêmes `WELCOME`, `MICROTEST`, `REMINDER` et `REPLY`.

## Règles (packages/core)

- `parseEmailSignup({ name, email })` : nom obligatoire (50 caractères), email obligatoire, mis en minuscules.
- `signParticipationLink` / `verifyParticipationLink` : JWT d'une autre audience que les liens `/t/`, qui désigne un testeur. Les liens des mails valent **180 jours** : un lien expiré laisserait le testeur sans aucun moyen de répondre ou de se désinscrire. Ceux envoyés dans Discord restent à 7 jours.
- `mayResendConfirmation(sentDates, now)` : 3 mails de confirmation au plus par inscription, espacés de 10 minutes.
- `parseTesterIdentifier` : id Discord ou email, pour la recherche RGPD de l'admin.

## Actions partagées (packages/db)

Pause, reprise, stop, question, accord et « micro-test suivant » existaient dans le bot, liés au compte Discord. Elles passent dans `@microbeta/db`, avec l'identité du demandeur (`{ discordUserId }` ou `"link"` quand le lien signé a déjà identifié le testeur). Le bot garde ses fonctions, qui les appellent : aucun changement de comportement.

## Site (apps/web)

- `server/email-signup.ts` : crée le testeur (`INVITED`, sans accord, `registerTester`) et place `send-welcome`. La réponse est la même que l'adresse soit nouvelle, déjà inscrite ou désinscrite : la page ne révèle pas qui participe.
- `server/participation.ts` et `/participation/[token]` : accord, état, options, accès au micro-test en cours.
- Page `/t/` : le message de fin parle du bon canal et propose le suivant.
- Admin : recherche et suppression par email. Page de confidentialité à jour.
- `TESTER_EMAIL_SIGNUP="off"` masque le choix email tant que Resend n'a pas de domaine vérifié.

## Bot (apps/bot)

- `send-welcome`, `send-microtest`, `reminder` et `reply` choisissent le canal du testeur. Mêmes vérifications, mêmes mises à jour.
- `email/deliver.ts` : le pendant de `deliverDm` pour les emails (journal `OutboundMessage` dans la même transaction que l'effet).
- Clés d'idempotence tirées de ce qui est envoyé (`microtest/<assignmentId>`…) : une tâche rejouée, ou replacée par le scheduler, ne renvoie pas le mail. Resend répond `409 invalid_idempotent_request` quand la clé a déjà servi avec un autre contenu (le jeton change) : c'est « déjà envoyé ».
- Emails en HTML et en texte, espacés de 250 ms (Resend : 10 requêtes par seconde).
- Le scheduler ne place des tâches que pour les canaux configurés. Le bot peut donc tourner sans Discord.

## Abus

- Le mail de confirmation ne contient rien de ce que l'inscrit a tapé (pas de nom) : on ne peut pas s'en servir pour envoyer un texte à un inconnu.
- Le nombre d'adresses est borné par la limite de testeurs de l'offre, et chaque adresse reçoit 3 confirmations au plus.

## Hors périmètre

Répondre dans le mail, changer de canal, traiter les adresses en erreur signalées après coup par Resend (webhook).

## Tests

- core : inscription, liens (autre audience, expiration), renvoi de la confirmation, identifiant admin.
- bot : contenu des emails (échappement HTML, liens des options), chaque tâche pour un testeur email, rejeu, échec, désinscrit, scheduler par canal.
- web : inscription (nouvelle, répétée, désinscrite, complète, fermée), page de participation, micro-test suivant.
- E2E : inscription par email, accord, réponse, pause, question, stop, et un lien ouvert sans clic ne change rien.
