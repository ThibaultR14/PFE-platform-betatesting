# #105 — B13 · Bouton ⏭️ et commande `/suivant` : recevoir le micro-test suivant sans attendre le délai

## Constat

Le porteur règle sur le site le délai entre deux micro-tests (`cadenceHours`, 48 h par défaut). Un testeur motivé qui veut enchaîner ne peut pas : le micro-test suivant est planifié à `completedAt + cadenceHours`, et le scheduler attend cette date.

## Ce qui change pour le testeur

- Nouvelle commande `/suivant`. Une seule campagne en cours : elle agit tout de suite. Plusieurs : menu de choix (`campaign:next`), comme `/pause`.
- Réponse éphémère :
  - `⏭️ C'est parti : le micro-test suivant de **Campagne** arrive dans quelques instants.`
  - micro-test en cours : `Termine d'abord le micro-test en cours (« Titre », question 2/4) : le suivant partira ensuite.`
  - pause, inactif, injoignable, pas d'accord : la phrase d'état déjà utilisée par 📊 (`bot.tester.state.*`) ;
  - campagne en pause ou terminée (date limite passée comprise) : les phrases de 📊 ;
  - tout fini : `bot.tester.where.allDone` ; rien de prêt (micro-test suivant pas encore planifié, archivé, sans question) : message dédié.
- **Bouton ⏭️ « Micro-test suivant »** sous le message de fin d'un micro-test, sur sa propre rangée au-dessus du panneau, quand le suivant arrive dans une heure ou plus et que le testeur n'est pas en pause (`offersNextNow`). Le texte ajoute : « Pas envie d'attendre ? Clique sur « Micro-test suivant » (ou tape `/suivant`) pour le recevoir tout de suite. »
- Clic : même effet que `/suivant`. Envoyé : le bouton disparaît du message (le panneau reste), confirmation éphémère. Refusé : réponse éphémère, le bouton reste.
- Le bouton n'est pas dans le panneau lui-même : le panneau suit aussi l'accueil, `/aide` et les réponses du porteur, où « suivant » n'a pas toujours de sens.
- `/aide` liste la commande.

## Règle (packages/core, `next-now.ts`)

`core.nextNowDecision(input, now)` → `send` (avec l'id de l'assignment) | `testerState` | `campaignPaused` | `campaignOver` | `inProgress` | `allDone` | `notReady`.

Ordre des vérifications :

1. testeur pas `ACTIVE` ou sans accord (`mayContact(status, "MICROTEST")`) → `testerState` ;
2. campagne terminée ou date limite passée (`core.campaignOver`) → `campaignOver` ; pas `ACTIVE` → `campaignPaused` ;
3. un assignment `SENT` / `IN_PROGRESS` → `inProgress` (un micro-test à la fois, comme le rythme normal) ;
4. le plus ancien assignment `SCHEDULED` dont le micro-test est actif et a au moins une question → `send` ;
5. aucun micro-test actif restant (`core.testerJourney().remaining === 0`) → `allDone`, sinon `notReady`.

Ce sont les conditions de `core.isDue`, sauf `scheduledAt <= now` : c'est le seul délai que la commande lève.

## Code (apps/bot)

- `tester/next-now.ts` : `sendNextNow({ prisma, jobs }, testerId, discordUserId, now)` lit le testeur (même compte Discord, sinon `notYou`), applique la règle, puis pour `send` :
  - mise à jour conditionnelle `scheduledAt = now` (`status = SCHEDULED`, `scheduledAt > now`) : si l'envoi par la file échoue, le scheduler le prendra au tick suivant ;
  - `enqueue(jobs, "send-microtest", { assignmentId })` : même clé que le scheduler, donc pas de doublon ; la tâche revérifie `core.isDue`.
- `TesterDeps.nextNow`, `createTesterDeps(prisma, jobs, webUrl)`.
- `discord/commands/next.ts` (`/suivant`), `PickAction` accepte `next`, `campaignSelect` le traite.
- Bouton `next:<testerId>` (`discord/tester/handlers.ts`), `completionComponents` (`tester/message.ts`), utilisé par le message de fin (`discord/answers/handlers.ts`).
- `tester/message.ts` : `nextNowContent(result)`.
- `microtest/message.ts` : `completionContent` ajoute l'astuce.

Pas de changement de schéma, pas de nouvelle tâche.

## Tests

- core : chaque issue de `nextNowDecision`, le plus ancien planifié, micro-test archivé ou sans question ignoré.
- bot unitaires : `/suivant` (aucune, une, plusieurs campagnes), menu `campaign:next`, bouton ⏭️ (envoyé, refusé, autre compte), `nextNowContent`, `completionComponents`, `offersNextNow`, astuce du message de fin.
- intégration : `sendNextNow` avance l'assignment et place `send-microtest` ; rejouer n'en place pas d'autre ; refus avec micro-test en cours, testeur en pause, autre compte Discord.
