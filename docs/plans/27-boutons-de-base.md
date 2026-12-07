# Plan #27 — Boutons de base : qui es-tu, échéance, progression, pause, stop

Issue : https://github.com/ThibaultR14/PFE-platform-betatesting/issues/27 · Branche : `feat/27-boutons-de-base`

## Ce que voit le testeur

- **Un panneau de boutons par campagne**, en deux rangées :
  - ℹ️ Qui es-tu ? · ⏰ Jusqu'à quand ? · 📊 Où j'en suis ?
  - ⏸ Pause (ou ▶️ Reprendre s'il est en pause) · 🛑 Stop. Le ❓ de #28 viendra dans cette rangée.
- **Où il apparaît** :
  - sous le message d'accueil, à la place du bouton « J'accepte » une fois l'accord donné ;
  - sous chaque message « 🎉 Micro-test terminé » (le moment naturel pour faire une pause) ;
  - dans la réponse à `/aide`.
  - Pas sous les questions : elles ont déjà jusqu'à deux rangées de boutons de réponse.
- **Commandes** : `/aide` (existe déjà, complétée), `/pause`, `/reprendre`, `/stop`. `/question` viendra avec #28. `/reprendre` n'est pas dans la SPEC, mais l'issue demande « Pause/Reprendre » : une commande explicite est plus claire qu'un `/pause` qui basculerait.

## Choix techniques

- **Plusieurs campagnes par compte Discord** : un `Tester` par campagne, donc une commande tapée en privé ne sait pas de quelle campagne on parle.
  - Les boutons du panneau portent l'id du testeur (`<préfixe>:<testerId>`) : pas d'ambiguïté.
  - Les commandes cherchent les **campagnes en cours** du compte : testeur avec accord, pas désinscrit, campagne `ACTIVE` ou `PAUSED` (25 au plus, la limite d'un menu Discord). Aucune : message « tu ne participes à aucune campagne en cours ». Une seule : on agit directement. Plusieurs : un menu de sélection « Choisis la campagne », puis on agit sur celle choisie (le message éphémère est modifié avec le résultat).
- **Règles dans `packages/core`** (`tester-status.ts`, fonctions pures) :
  - transitions du testeur, sur le modèle de `campaign-status.ts` : `pause` ACTIVE → PAUSED, `resume` PAUSED → ACTIVE, `stop` tout statut sauf OPTED_OUT → OPTED_OUT. `testerTransition(action)` donne `{ from, to }`, utilisé pour la mise à jour conditionnelle ;
  - `mayContact(status, kind)` : la règle commune de tous les envois, par type d'`OutboundMessage`. WELCOME : INVITED ; MICROTEST et REMINDER : ACTIVE ; REPLY : tous sauf INVITED et OPTED_OUT ; FALLBACK_EMAIL : UNREACHABLE. **OPTED_OUT n'autorise rien** (critère de l'issue). `isDue` et `send-welcome` s'en servent dès maintenant ; les tâches `reminder` (#26), `reply` (#28) et `fallback-email` (#30) devront s'en servir, et pourront ajuster leur ligne ;
  - `testerJourney(microTests, assignments, deadline)` : micro-tests actifs, terminés, restants, micro-test en cours (avec le rang de la question), date du suivant (`null` s'il tomberait après la date limite). Sert à « Où j'en suis ? » et « Jusqu'à quand ? ».
- **Changement de statut** (`apps/bot/src/tester/status.ts`, `changeTesterStatus(prisma, testerId, discordUserId, action)`) :
  - testeur inconnu (supprimé) ou autre compte Discord : refus ;
  - mise à jour conditionnelle (`updateMany` où `status IN from`) : deux clics simultanés ne font qu'un changement, et un statut modifié entre-temps (relance, injoignable) n'est pas écrasé ;
  - résultat : `changed`, `unchanged` (déjà en pause, déjà actif, déjà désinscrit) ou `notAllowed` (pause ou reprise d'un testeur INVITED, INACTIVE ou UNREACHABLE), avec le statut et le nom de la campagne pour le message.
  - Pause : rien d'autre ne change. Le scheduler filtre déjà par statut, et un testeur en pause peut finir le micro-test en cours (décision #25). Reprise : ce qui était arrivé à échéance part au tick suivant.
  - Stop : `OPTED_OUT` suffit. Le scheduler et `send-microtest` ne lui envoient plus rien, `recordAnswer` refuse ses réponses, le lien d'invitation ne le réinscrit pas. Les assignments restent tels quels (le tableau de bord les affiche).
- **Stop demande une confirmation sur le bouton, pas sur la commande** : un clic sur 🛑 répond en éphémère « Tu veux vraiment quitter X ? » avec un bouton rouge « Oui, quitter la campagne ». `/stop` tapé est déjà un geste volontaire : il désinscrit tout de suite (« désinscription immédiate » de la SPEC). Le message de fin rappelle comment faire supprimer ses réponses (au porteur, page de confidentialité).
- **Pause et Reprendre modifient le panneau** : après le clic, le message garde son texte et le bouton bascule (⏸ ↔ ▶️), avec une confirmation éphémère en plus. Un panneau resté sur « Pause » alors que le testeur s'est mis en pause par `/pause` se corrige au clic (« tu es déjà en pause », et le bouton devient ▶️).
- **Réponses des boutons d'information**, en éphémère, lues en BDD à chaque clic (critère : vraies données de la campagne) :
  - ℹ️ : le bot, la campagne et son porteur, la description du produit (coupée), le lien du produit et la page de confidentialité ;
  - ⏰ : date limite (ou « pas de date limite »), micro-tests restants et leur durée, rythme d'envoi ;
  - 📊 : micro-tests terminés sur le total, micro-test en cours (« question 2/4 »), prochain envoi, et l'état (en pause, campagne en pause chez le porteur, inactif) ;
  - testeur désinscrit : « tu as quitté cette campagne », sur tous les boutons du panneau.
- **Dates en horodatage Discord** (`<t:…:D>` pour la date, `<t:…:R>` pour « dans 3 jours ») : Discord les affiche dans le fuseau et la langue du testeur, ce qui règle la question des fuseaux horaires (risque n° 6 de la SPEC).
- **Commandes avec accès à la BDD** : `commands` devient `createCommands(deps)`, comme `createComponents`. `CommandInteraction` gagne `user` ; `EphemeralReply` et `MessageUpdate` acceptent des rangées de composants.
- **`customId`** : `info`, `until`, `where`, `pause`, `resume`, `stop`, `stopok` suivis de `:<testerId>` ; menu de choix de campagne `campaign:<action>` (`panel`, `pause`, `resume`, `stop`), dont les valeurs sont des ids de testeurs. Ownership revérifiée à chaque clic.
- **Pas de modification de `schema.prisma`.**
- **Hors de cette issue** : un testeur INACTIVE ou UNREACHABLE qui clique sur Reprendre n'est pas réactivé. Ce sera à trancher avec les relances (#26) et l'email de secours (#30), qui définissent ces statuts. En attendant, il reçoit un message qui explique pourquoi il ne reçoit plus rien.

## Fichiers touchés

| Fichier                                                  | Changement                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------ |
| `packages/core/src/tester-status.ts`                     | transitions du testeur, `mayContact()`                                   |
| `packages/core/src/journey.ts`                           | `testerJourney()`                                                        |
| `packages/core/src/scheduling.ts`                        | `isDue` passe par `mayContact`                                           |
| `packages/core/src/index.ts`                             | exports                                                                  |
| `apps/bot/src/tester/status.ts`                          | `changeTesterStatus()`                                                   |
| `apps/bot/src/tester/overview.ts`                        | `ongoingCampaigns()`, `loadTesterOverview()`                             |
| `apps/bot/src/tester/message.ts`                         | panneau de boutons, textes ℹ️ ⏰ 📊, résultats de pause, reprise, stop   |
| `apps/bot/src/discord/tester/*.ts`                       | `customId`, handlers des boutons du panneau, menu de choix de campagne   |
| `apps/bot/src/discord/commands/*.ts`                     | `/aide` complétée, `/pause`, `/reprendre`, `/stop`, `createCommands()`   |
| `apps/bot/src/discord/buttons/*.ts`                      | composants du panneau enregistrés, panneau sous l'accueil après l'accord |
| `apps/bot/src/discord/answers/handlers.ts`               | panneau sous le message de fin de micro-test                             |
| `apps/bot/src/microtest/answer.ts`                       | le résultat porte le statut du testeur (bouton Pause ou Reprendre)       |
| `apps/bot/src/welcome/send-welcome.ts`                   | passe par `mayContact`                                                   |
| `apps/bot/src/discord/fake-interaction.ts`, `index.ts`   | faux objets, câblage                                                     |
| `packages/i18n/src/fr.ts`                                | `bot.tester.*`, commandes, aide                                          |
| `docs/decisions.md`, `docs/architecture.md`, `dev-setup` | décisions, flux des boutons de base, test manuel                         |

## Tests

- **Unitaires** :
  - `core/tester-status` : chaque transition permise et refusée ; `mayContact` pour chaque statut et chaque type ; **OPTED_OUT : aucun envoi, quel que soit le type** (critère) ;
  - `core/scheduling` : `isDue` faux pour un testeur désinscrit ou en pause ;
  - `core/journey` : comptes, micro-tests archivés ignorés, micro-test en cours et rang de la question, prochain envoi, après la date limite, tout terminé ;
  - `tester/message` : panneau (Pause ou Reprendre, `customId` sous 100 caractères), textes avec et sans date limite, lien produit, page de confidentialité, état en pause, désinscrit ;
  - `discord/tester` (fausses dépendances) : chaque bouton, bascule du panneau, confirmation du stop, autre compte Discord, testeur inconnu ;
  - `discord/commands` : aucune, une ou plusieurs campagnes (menu), `/stop` immédiat, noms et descriptions tirés de l'i18n.
- **Intégration** (`apps/bot/src/tester/tester.int.test.ts`) :
  - pause, reprise, stop : statut changé, rejoué sans effet, autre compte refusé, INACTIVE non réactivé ;
  - **après stop, le scheduler ne place plus rien pour ce testeur et `send-microtest` n'envoie rien** (critère) ;
  - campagnes en cours : désinscrits, sans accord et campagnes terminées exclus ;
  - aperçu : vraies données (nom, porteur, date limite, progression).
- **À la main** (bot de test, `welcome:test <id> --reset`) :
  - accepter : le panneau remplace le bouton ; ℹ️ ⏰ 📊 répondent avec les données de la campagne de démo ;
  - ⏸ : le bouton devient ▶️, testeur `PAUSED` dans `db:studio`, avancer la date du prochain assignment : rien ne part ; ▶️ : il part dans la minute ;
  - `/aide`, `/pause`, `/reprendre` ; 🛑 puis « Oui, quitter » : `OPTED_OUT`, plus rien ne part ;
  - un second testeur sur une autre campagne (seed) : `/pause` propose le menu.

## Critères d'acceptation (issue)

- [x] Les réponses utilisent les vraies données de la campagne.
- [x] Après `/stop`, plus aucune tâche n'envoie de message à ce testeur (test `core`).

## Alternatives écartées

- **Une option `campagne` avec autocomplétion** sur chaque commande : il faut gérer les interactions d'autocomplétion, et le testeur doit taper un nom. Le menu ne s'affiche que quand il y a plusieurs campagnes, ce qui reste rare.
- **Le panneau sous chaque question** : jusqu'à quatre rangées par message, pour des boutons dont on se sert rarement.
- **Stop sans confirmation sur le bouton** : un clic de travers serait définitif, puisqu'un désinscrit ne peut pas revenir.
- **Un seul bouton Pause qui bascule selon l'état en BDD** : un panneau ancien afficherait « Pause » à un testeur en pause, et le clic le ferait reprendre.
- **Dates écrites en toutes lettres** (heure de Paris) : fausses pour un testeur dans un autre fuseau, alors que Discord sait les afficher.
