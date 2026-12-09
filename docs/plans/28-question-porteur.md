# Plan #28 — Question au porteur et réponse renvoyée

Issue : https://github.com/ThibaultR14/PFE-platform-betatesting/issues/28 · Branches : `feat/28-schema-reponse-envoyee` (schéma, PR à part), puis `feat/28-question-porteur`

## Ce que voit le testeur

- **❓ Poser une question** dans la 2e rangée du panneau : ⏸ (ou ▶️) · ❓ · 🛑.
- Au clic, une **fenêtre de saisie** « Question au porteur » (1 000 caractères au plus). À l'envoi, une confirmation visible par lui seul, qui rappelle sa question : « ✅ C'est transmis à **Léa** (**Appli de covoiturage**). Je t'enverrai sa réponse ici. »
- **`/question`** : aucune campagne en cours → « tu ne participes à aucune campagne en cours » ; une seule → la fenêtre s'ouvre directement ; plusieurs → le menu « Choisis la campagne », puis la fenêtre.
- Quand le porteur répond dans la boîte de réception du site, un **message privé** : « 💬 **Léa** a répondu à ta question sur **Appli de covoiturage** : », la question rappelée en citation, puis la réponse. Le panneau suit, pour reposer une question ou faire une pause.
- `/aide` cite `/question`.

## Choix techniques

- **Qui peut poser une question** : `core.mayAskOwner(status)`, les mêmes statuts que `mayContact(status, "REPLY")`. On n'accepte une question que si la réponse pourra lui être renvoyée. Désinscrit ou sans accord : refus. La campagne peut être en pause ou terminée : le porteur lit encore sa boîte.
- **Validation** : `core.parseTesterQuestion` (espaces retirés, non vide, 1 000 caractères au plus), sur le modèle de `parseReplyInput`. La fenêtre fixe aussi la longueur maximale.
- **Le bouton ❓ ouvre la fenêtre sans lire la BDD**, comme « ✏️ Répondre » : la fenêtre doit être la première réponse à l'interaction. Tout est vérifié à l'envoi (testeur supprimé, autre compte Discord, désinscrit).
- **Fenêtre ouverte depuis une commande** : Discord la renvoie sans message d'origine (`isFromMessage()` faux), alors que `client.ts` ne traite aujourd'hui que les fenêtres ouvertes depuis un message. Nouveau type `FormInteraction` (sans `message` ni `update`) et `BotComponents.forms` : la fenêtre de question est traitée d'où qu'elle vienne (❓, menu ou commande). `CommandInteraction` et `SelectInteraction` gagnent `showModal`.
- **`customId`** : `ask:<testerId>` (bouton ❓), `askm:<testerId>` (fenêtre), champ `question` ; menu `campaign:question`.
- **Enregistrement** (`apps/bot/src/question/ask.ts`, `askOwner`) : relit le testeur, vérifie le compte Discord et `mayAskOwner`, crée la `TesterQuestion` `OPEN` (visible tout de suite dans la boîte de réception). Résultat : `asked`, `unknownTester`, `notYou`, `notAllowed` ou `invalid`.
- **Tâche `reply`** (`apps/bot/src/question/send-reply.ts`) :
  - relit la question, et n'envoie rien si elle a disparu (testeur supprimé, #67), si elle n'est pas `ANSWERED`, si la réponse est déjà partie (`replySentAt`) ou si `mayContact(status, "REPLY")` est faux (désinscrit) ;
  - envoie, puis pose `replySentAt` et écrit `OutboundMessage` `REPLY` `SENT` dans une transaction. C'est le même ordre que `send-microtest` : si le bot tombe entre les deux, mieux vaut un doublon qu'une réponse du porteur perdue ;
  - en cas d'échec : `OutboundMessage` `REPLY` `FAILED`. Si Discord refuse le message privé, le testeur `ACTIVE` passe `UNREACHABLE` (même règle que `send-microtest`), sans nouvel essai. Toute autre erreur est relancée, et pg-boss réessaie.
- **Schéma : `TesterQuestion.replySentAt DateTime?`** (PR à part, annoncée à Thibault). C'est le seul moyen de savoir, question par question, si la réponse est partie (critère « rejoué : un seul message ») : `OutboundMessage` ne connaît que le testeur, donc avec deux questions on ne saurait pas laquelle. Le site pourra s'en servir pour afficher « réponse remise au testeur » (piste site, hors de cette issue).
- **Taille du message de réponse** : la réponse du porteur (1 500 caractères au plus, `REPLY_MAX`) n'est jamais coupée. La question rappelée est mise sur une ligne et coupée à 200 caractères. Le tout tient dans les 2 000 caractères d'un message Discord, même avec le nom de campagne le plus long (100).
- **Petit nettoyage** : `errorText` (déjà en double dans `send-welcome` et `send-microtest`) va dans `messaging.ts`.

## Fichiers touchés

| Fichier                                                        | Changement                                                                         |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `packages/db/prisma/schema.prisma`, migration                  | `TesterQuestion.replySentAt` (PR de schéma)                                        |
| `packages/core/src/tester-question.ts`, `index.ts`             | `TESTER_QUESTION_MAX`, `parseTesterQuestion()`, `mayAskOwner()`                    |
| `apps/bot/src/question/ask.ts`                                 | `askOwner()`                                                                       |
| `apps/bot/src/question/send-reply.ts`                          | tâche `reply`                                                                      |
| `apps/bot/src/question/message.ts`                             | fenêtre de saisie, confirmation, message de réponse                                |
| `apps/bot/src/jobs.ts`, `messaging.ts`                         | handler `reply` branché, `errorText` partagé                                       |
| `apps/bot/src/tester/message.ts`                               | ❓ dans le panneau                                                                 |
| `apps/bot/src/discord/tester/*.ts`                             | `customId`, bouton ❓, fenêtre, menu `campaign:question`, dépendance `ask`         |
| `apps/bot/src/discord/commands/*.ts`                           | `/question`, `showModal` sur les commandes                                         |
| `apps/bot/src/discord/buttons/*.ts`, `client.ts`               | `FormInteraction`, `forms`, routage des fenêtres ouvertes depuis une commande      |
| `apps/bot/src/discord/fake-interaction.ts`                     | `showModal` sur les fausses commandes et menus, fausse fenêtre sans message        |
| `packages/i18n/src/fr.ts`                                      | `bot.question.*`, bouton ❓, commande `/question`, aide                            |
| `docs/SPEC.md`, `decisions.md`, `architecture.md`, `dev-setup` | modèle de données, décisions, flux, test à la main                                 |
| `docs/demo.md`                                                 | B7 n'est plus « pas encore dans la démo » ; le testeur en direct pose une question |

## Tests

- **Unitaires** :
  - `core/tester-question` : question vide, trop longue, espaces retirés ; `mayAskOwner` pour chaque statut (désinscrit et sans accord refusés) ;
  - `question/message` : message de réponse avec les plus longues valeurs ≤ 2 000 caractères, réponse jamais coupée, question sur une ligne, panneau joint ; fenêtre (limites Discord du titre et du libellé) ;
  - `discord/tester` : ❓ ouvre la fenêtre du bon testeur ; envoi de la fenêtre → `ask` avec le texte saisi, puis chaque résultat ; menu `campaign:question` → fenêtre ;
  - `discord/commands` : `/question` avec 0, 1 ou plusieurs campagnes ; la commande est dans la liste et respecte les limites ;
  - `tester/message` : le panneau a ❓ dans sa 2e rangée.
- **Intégration** (`apps/bot/src/question/question.int.test.ts`) :
  - `askOwner` : question `OPEN` créée ; désinscrit, autre compte, testeur inconnu, texte vide refusés ;
  - `sendReply` : envoyée une fois, puis **rejouée sans second message** (critère) ; désinscrit, question pas répondue, question supprimée : rien ; message privé refusé : `FAILED` et testeur `UNREACHABLE` ; erreur passagère : relancée, `replySentAt` reste vide.
- **À la main** (bot de test, `welcome:test <id> --reset`, site lancé) : ❓ puis une question → elle apparaît dans `/app/inbox` ; y répondre → le message privé arrive avec la question et la réponse ; `/question` ; redémarrer le bot : pas de second message.

## Critères d'acceptation (issue)

- [ ] De bout en bout avec W12 : question posée, visible dans la boîte de réception, réponse reçue sur Discord.
- [ ] `reply` rejoué : un seul message.

## Alternatives écartées

- **Poser `replySentAt` avant d'envoyer** : un plantage entre les deux perdrait la réponse du porteur sans que personne le sache.
- **Dédoublonner avec `OutboundMessage`** (compter les `REPLY` du testeur) : faux dès que deux questions du même testeur reçoivent une réponse à peu d'intervalle.
- **Le `nonce` de Discord** (`enforce_nonce`) : il ne protège que quelques minutes, alors qu'une tâche reprise après un redémarrage du bot arrive bien plus tard.
- **`/question` avec une option texte** : avec plusieurs campagnes, il faudrait garder le texte le temps du choix, et l'issue demande une fenêtre de saisie.
- **Confirmation visible de tous** : la commande marche aussi sur un serveur, où la question deviendrait publique.
- **Une limite de questions ouvertes par testeur** : pas demandée, et les testeurs sont amenés par le porteur.
