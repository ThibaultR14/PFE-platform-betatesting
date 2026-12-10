# Plan — #31 B10 · Fiabilité des envois : débit limité et journal

## Objectif

Les messages privés du bot partent à un rythme limité, une erreur passagère de Discord (429, 5xx, délai dépassé) est réessayée avec un délai croissant, et **chaque** message privé, réussi ou non, laisse une ligne `OutboundMessage`.

## État de départ

- Les 4 tâches d'envoi (`send-welcome`, `send-microtest`, `reminder`, `reply`) journalisent déjà leurs envois, avec le même bloc try/catch recopié dans chacune.
- Deux envois ne sont pas journalisés :
  - la 1re question envoyée après les documents (`send-microtest`, #84) ;
  - la question suivante et le message de fin, envoyés après une réponse (`discord/answers/handlers.ts`).
- pg-boss : 3 nouvelles tentatives (4 essais au total), à partir de 30 s puis avec un délai croissant (`retryBackoff`). Toute erreur autre que « messages privés fermés » est réessayée, même une requête que Discord refuse et refusera toujours (400, 403…).
- discord.js attend tout seul la fin d'un 429, aussi longtemps qu'il le faut, et réessaie 3 fois les 5xx et les délais dépassés. Un 429 long bloque donc le worker.
- Aucune limite de débit à nous : 4 files d'envoi travaillent en parallèle, chacune aussi vite qu'elle peut.

## Choix

### 1. Trois sortes d'échec, triées dans `discord/dm.ts`

| Erreur                             | Exemple                                                                        | Ce qu'on fait                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `DmUnavailableError` (existe déjà) | 50007, pas de serveur en commun, compte supprimé                               | `FAILED`, testeur `ACTIVE` → `UNREACHABLE`, pas de nouvel essai                            |
| `DmRejectedError` (nouvelle)       | autre réponse 4xx de Discord que 429 : message trop long (50035), accès refusé | `FAILED`, échec **définitif** de la tâche (`deadletter`) : la réessayer ne changerait rien |
| toute autre erreur                 | `RateLimitError` (429), `HTTPError` 5xx, délai dépassé, réseau                 | `FAILED`, erreur relancée : pg-boss réessaie avec un délai croissant                       |

- **429** : le client discord.js est réglé avec `rest.rejectOnRateLimit` : il attend lui-même une limite courte (≤ 10 s) et lève `RateLimitError` au-delà. Le worker n'est plus bloqué, et la tâche repart plus tard grâce aux nouvelles tentatives de pg-boss.
- **`PermanentJobError`** (nouveau, `packages/jobs`) : un handler qui la lève fait passer la tâche en échec définitif (`deadletter`), sans consommer les nouvelles tentatives. C'est le même chemin que pour un payload invalide.

### 2. Un seul endroit pour envoyer et journaliser : `apps/bot/src/outbound.ts`

`deliverDm({ prisma, dm }, { testerId, discordUserId }, kind, message, options)` :

- envoi réussi : `OutboundMessage` `SENT`, dans la même transaction que les écritures données par l'appelant (`onSent`, par ex. l'assignment qui passe `SENT`) → `"sent"` ;
- messages privés fermés : `FAILED` et `ACTIVE` → `UNREACHABLE` dans une transaction → `"unreachable"`. La mise à jour est conditionnelle (`status = ACTIVE`), donc sans effet sur un testeur `INVITED` (accueil) ou en pause, comme aujourd'hui ;
- autre échec : `FAILED`, puis l'erreur est relancée (`PermanentJobError` pour une `DmRejectedError`). Avec `retry: false`, on renvoie `"failed"` au lieu de relancer : c'est le cas de la 1re question après les documents, que les relances reposeront.

Les 4 tâches et les réponses dans la conversation passent par cette fonction. B9 (#30) n'aura qu'un endroit à modifier pour lancer `fallback-email` quand un testeur devient injoignable.

Ce qui devient journalisé :

- la 1re question après les documents : `MICROTEST` ;
- après une réponse, la question suivante et le message de fin : `MICROTEST`.

### 3. Débit limité : `throttleDms` (`apps/bot/src/discord/throttle.ts`)

- C'est une enveloppe autour du `DmSender` : un seul message privé à la fois, et **au moins 1 s** entre deux envois. Elle est partagée par toutes les tâches.
- Un échec ne bloque pas la file : le message suivant part quand même.
- Elle ne s'applique **pas** aux messages qui suivent un clic du testeur (question suivante, message de fin). Ceux-là répondent à une action du testeur, ne peuvent pas partir en masse, et doivent arriver tout de suite.
- Ordre de grandeur : 100 testeurs qui reçoivent un micro-test au même tick, soit 100 à 200 messages, partent en 2 à 4 minutes.
- pg-boss : `localConcurrency: 1` et `batchSize: 1`, écrits explicitement dans `registerWorkers`. Ce sont les valeurs par défaut, mais le débit en dépend.

## Fichiers

- `packages/jobs/src/workers.ts` (+ `index.ts`) : `PermanentJobError` → `deadletter`, options de worker explicites.
- `apps/bot/src/messaging.ts` : `DmRejectedError`.
- `apps/bot/src/discord/dm.ts` : tri des erreurs (`toDmError`).
- `apps/bot/src/discord/client.ts` : `rest.rejectOnRateLimit`.
- `apps/bot/src/discord/throttle.ts` (nouveau) : `throttleDms`.
- `apps/bot/src/outbound.ts` (nouveau) : `deliverDm`.
- `send-welcome.ts`, `send-microtest.ts`, `send-reminder.ts`, `send-reply.ts` : passent par `deliverDm`.
- `discord/answers/handlers.ts`, `discord/buttons/index.ts` : envoi journalisé après une réponse.
- `apps/bot/src/index.ts` : un seul `DmSender` limité pour les tâches.
- Docs : `architecture.md` (fiabilité des tâches), `decisions.md`.

## Tests

- `dm.test.ts` : 50007 → `DmUnavailableError` ; 400 / 403 (autre code) → `DmRejectedError` ; `RateLimitError`, `HTTPError` 500 et erreur réseau passent telles quelles.
- `throttle.test.ts` (horloge simulée) : envois un par un, espacés d'au moins l'intervalle, un échec ne bloque pas le suivant.
- `outbound.int.test.ts` :
  - **un 429 (`RateLimitError`) : ligne `FAILED`, l'erreur est relancée (la tâche sera réessayée), ce n'est pas une `PermanentJobError`, le statut du testeur ne change pas** ;
  - 400 → `FAILED` + `PermanentJobError` ;
  - 50007 → `FAILED` + `UNREACHABLE` ;
  - réussite → `SENT` avec les écritures `onSent` ;
  - `retry: false` → `"failed"` sans relancer.
- `jobs.int.test.ts` : une erreur ordinaire laisse la tâche en `retry` ; une `PermanentJobError` la passe en `failed` sans nouvel essai.
- Tests d'intégration existants des tâches : la 1re question après les documents laisse maintenant une 2e ligne `MICROTEST` `SENT`.
- `handlers.test.ts` : la question suivante passe par l'envoi journalisé.
