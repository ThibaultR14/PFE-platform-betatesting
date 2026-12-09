# Plan — #26 B5 · Relances automatiques

## Objectif

Un testeur qui ne répond pas à un micro-test reçoit deux relances, puis passe « inactif ». Le porteur peut aussi relancer à la main depuis le tableau de bord. Une relance repose la question en cours, ce qui couvre aussi le cas laissé par B11 (1re question en échec après les documents).

## Décisions

Tranchées avec l'utilisateur le 2026-12-09 :

- **Passage en `INACTIVE` après un dernier délai**, et pas dès la relance 2 : le testeur a le temps de répondre à la 2e relance. Ce délai est l'écart entre les deux relances (`gap = reminder2Hours − reminder1Hours`). Avec les valeurs par défaut : relance 1 à J+1, relance 2 à J+3, inactif à J+5.
- **« Relancer maintenant » envoie la relance suivante** (n°1 ou n°2) : le compteur avance, et le bouton disparaît après 2 relances. Le contrat de la tâche `reminder` ne change pas.
- **Un testeur inactif qui répond, ou qui clique sur « Reprendre », redevient `ACTIVE`.** Le cas `UNREACHABLE` reste pour B9 (#30).

Choix techniques :

- **`core.reminders.nextAction(assignment, campaign, now)`** renvoie `none`, `reminder1`, `reminder2` ou `markInactive`. C'est la seule règle, et le tick l'applique en JS (comme `selectDue`). Seuils :
  - relance 1 : `sentAt + r1`, et `r1` après la dernière réponse ;
  - relance 2 : `sentAt + r2`, et `gap` après la relance 1 et après la dernière réponse ;
  - inactif : `sentAt + r2 + gap`, et `gap` après la relance 2 et après la dernière réponse.

  Ce qui en découle :
  - un testeur silencieux suit exactement J+1, J+3, J+5 ;
  - un testeur qui répond en ce moment n'est pas relancé au milieu du micro-test ;
  - après une longue pause ou une panne du bot, les relances restent espacées de `gap` au lieu de partir à une minute d'écart ;
  - une relance manuelle décale la suite d'autant.

- **Rien ne se passe** (`none`) si :
  - l'assignment n'est pas `SENT` / `IN_PROGRESS` ;
  - le testeur n'est pas joignable pour une relance (`mayContact(status, "REMINDER")`, donc `ACTIVE` seulement) ;
  - la campagne n'est pas `ACTIVE` ;
  - la date limite est passée.
- **Le tick** (`scheduler-tick`, chaque minute) ajoute une passe « relances » :
  - Il lit les assignments envoyés de testeurs `ACTIVE` dans des campagnes `ACTIVE`, par pages de 500 classées par `id`, pour ne laisser personne de côté. Il n'y a pas de filtre horaire en SQL : les délais dépendent de chaque campagne, et `nextAction` reste la règle de référence.
  - `reminder1` / `reminder2` : une tâche `reminder` est placée, avec la clé par défaut `reminder:<id>:<n>`.
  - `markInactive` : mise à jour conditionnelle du testeur (`ACTIVE` → `INACTIVE`, seulement si l'assignment est toujours ouvert avec 2 relances). Pas de message : un inactif ne reçoit plus de relance.
- **La tâche `reminder`** (`apps/bot/src/reminder/send-reminder.ts`) peut être rejouée sans doublon :
  - Elle relit l'assignment et ne fait rien si celui-ci a disparu (testeur supprimé, #67), s'il est terminé, si `reminderCount` a déjà atteint ce numéro, ou si le testeur ou la campagne ne permettent plus l'envoi.
  - Elle n'applique pas les délais : le tick les a vérifiés, et une relance manuelle les ignore.
  - **Message** : une phrase de rappel (« ⏰ Petit rappel… » ou « ⏰ Dernier rappel… »), puis la question en cours (`core.nextQuestion` sur les réponses déjà données) avec ses boutons et le lien web. L'ancien message garde ses boutons : une double réponse donne déjà « déjà répondu ».
  - **Après l'envoi** : `reminderCount = n` et `lastReminderAt = now`, dans la même transaction que l'`OutboundMessage` `REMINDER` `SENT`. La mise à jour est conditionnelle (`reminderCount = n − 1`, assignment encore ouvert).
  - **Messages privés fermés** : même règle que `send-microtest`, le testeur `ACTIVE` passe `UNREACHABLE` et l'échec est journalisé. Une erreur passagère est journalisée puis relancée, pour que pg-boss réessaie.
  - **Aucune question restante** (toutes archivées après l'envoi) : le micro-test est terminé et le suivant planifié, comme dans `recordAnswer`. Sinon, le tick replacerait une relance chaque minute.
- **Reprise** (`resume`, depuis `PAUSED` ou `INACTIVE`) : le `reminderCount` de l'assignment ouvert repasse à 0, dans la même transaction que le changement de statut. Le cycle repart, et la relance 1 repose tout de suite la question en cours si son délai est passé. Sans cela, un testeur repris après 2 relances repasserait inactif à la minute suivante.
- **Réponse d'un testeur inactif** (Discord et page web) : il repasse `ACTIVE` dans la transaction de la réponse (`core.statusAfterAnswer`). Sinon, le micro-test suivant ne partirait jamais.
- **Panneau** : un testeur `INACTIVE` voit « ▶️ Reprendre » à la place de « ⏸️ Pause », et le texte de son statut dit comment reprendre.
- **Site** :
  - `getCampaignProgress` ajoute par ligne `canRemind` (`core.manualReminder`) et `reminderCount` (assignment ouvert) ;
  - bouton cloche « Relancer » dans la ligne de la matrice, à côté de la suppression, et mention « Relancé n fois » sous le statut ;
  - action serveur `remindTesterAction`, puis `remindTesterNow` (`apps/web/src/server/reminders.ts`), qui revérifie le porteur et la règle, puis place la tâche `reminder` ;
  - un double clic retombe sur la même clé, donc une seule tâche.
  - Ce code est dans `apps/web` (piste de Thibault) : à signaler dans la PR.
- **Pas de changement de schéma** : `reminderCount`, `lastReminderAt` et `INACTIVE` existent déjà.

## Étapes

1. `packages/core/src/reminders.ts` :
   - `nextAction`, `manualReminder` et `statusAfterAnswer` ;
   - `resume` autorisé depuis `INACTIVE` (`tester-status.ts`) ;
   - tests unitaires exhaustifs : délais personnalisés, testeur en pause, campagne en pause ou terminée, date limite, assignment terminé, réponse récente, relance tardive, relance manuelle.
2. `apps/bot/src/reminder/send-reminder.ts`, avec son message (`message.ts`) et les textes i18n `bot.reminder.*`. Tests unitaires du message.
3. `apps/bot/src/reminder/reminder-tick.ts`, appelé par `scheduler-tick` dans `jobs.ts`, qui branche aussi le handler `reminder`.
4. `recordAnswer` (bot) et `submitWebAnswers` (site) : un inactif qui répond repasse `ACTIVE`. `changeTesterStatus` : la reprise remet `reminderCount` à 0. Panneau et texte `INACTIVE`.
5. Tests d'intégration du bot :
   - la relance repose la bonne question, et une tâche rejouée n'envoie rien ;
   - rien ne part pour un assignment terminé, un testeur supprimé ou désinscrit ;
   - messages privés fermés → `UNREACHABLE`, erreur passagère → `FAILED` puis exception ;
   - assignment `SENT` sans réponse (cas B11) : la question 1 est reposée ;
   - tick : relance 1 placée seulement quand elle est due, passage en inactif, rien pour un testeur en pause ;
   - reprise depuis `INACTIVE`, et réponse d'un inactif.
6. Site :
   - `remindTesterNow` et l'action serveur ;
   - `progress.ts` (`canRemind`, `reminderCount`) ;
   - bouton et mention dans `progress-matrix.tsx`, textes `web.dashboard.remind.*` ;
   - test d'intégration : porteur vérifié, bon numéro de relance, refus après 2 relances ou si le micro-test est terminé.
7. Docs :
   - `architecture.md` (§ 3) ;
   - `decisions.md` ;
   - `demo.md` : B5 n'est plus « pas encore dans la démo », et la relance manuelle peut être montrée en direct.
8. Vérification à la main :
   - `pnpm db:seed`, puis `welcome:test` ;
   - réglages de rythme à 1 h, ou relance manuelle depuis le tableau de bord ;
   - la relance arrive dans Discord avec la question en cours.
