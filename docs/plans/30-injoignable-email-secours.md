# Plan — #30 B9 · Testeur injoignable et email de secours

## Objectif

Quand Discord refuse un message privé (50007, plus de serveur en commun, compte supprimé), le testeur passe `UNREACHABLE` et, si on a son email, il reçoit **un seul** email (Resend) : on n'arrive plus à lui écrire, le lien vers son micro-test en cours sur le web, et comment revenir sur Discord.

## État de départ

- `deliverDm` (`apps/bot/src/outbound.ts`, #31) fait déjà `ACTIVE` → `UNREACHABLE` sur `DmUnavailableError`, dans une transaction avec la ligne `OutboundMessage` `FAILED`. Mise à jour conditionnelle : sans effet sur `INVITED` (accueil) ni `PAUSED`.
- La tâche `fallback-email` existe dans `packages/jobs` (payload `{ testerId }`, clé `fallback-email:<testerId>`), mais son handler ne fait que loguer.
- `UNREACHABLE` est définitif : ni « Reprendre » ni une réponse ne le réactivent.
- `Tester.email` n'est rempli nulle part (ni page, ni scope OAuth). `RESEND_API_KEY` et `EMAIL_FROM` sont dans `.env.example`, mais pas lus.
- La page web `/t/<jeton>` refuse un assignment `SCHEDULED` (`notSent`). Or le cas principal est un `send-microtest` refusé : l'assignment reste `SCHEDULED`.

## Décisions (prises avec l'utilisateur le 2026-12-10)

1. **Un injoignable peut revenir par « Reprendre »** (`/reprendre` ou ▶️, comme un inactif). L'email lui dit de rouvrir ses messages privés puis de reprendre. Une réponse (Discord ou web) ne le réactive pas : elle ne prouve pas qu'on peut de nouveau lui écrire.
2. **La collecte de l'email est une issue à part** (#96, champ facultatif sur la page d'accord `/join`, côté site). B9 ne touche que le bot. Pour essayer : `welcome:test --email=<adresse>`.

## Choix

### 1. Le déclencheur : `deliverDm`, seulement sur le passage `ACTIVE` → `UNREACHABLE`

- La transaction du refus devient interactive. `updateMany({ status: ACTIVE })` renvoie `count` : seule la requête qui a fait le passage (`count = 1`) place `fallback-email`, et seulement si le testeur a un email. Deux envois refusés en même temps ne placent donc qu'une tâche, et un testeur déjà `UNREACHABLE` (réponse du porteur refusée) n'en place pas.
- Sans email : seulement le statut (critère de l'issue).
- **La tâche ne part pas** (pg-boss en panne) : le testeur repasse `ACTIVE` (mise à jour conditionnelle `status = UNREACHABLE`), puis l'erreur est relancée. La tâche d'envoi est réessayée et refera le passage. C'est le même schéma que `replyToQuestion` côté site.
- `deliverDm` reçoit donc le `JobSender` : `{ prisma, dm, jobs }`. Les 4 tâches l'ont déjà (`createJobHandlers`). Pour les réponses dans la conversation (`createComponents`), `index.ts` crée l'instance pg-boss avant de connecter Discord. Elle reste démarrée après Discord, comme aujourd'hui.

### 2. La tâche `fallback-email` (`apps/bot/src/email/send-fallback-email.ts`)

Elle relit tout et peut être rejouée :

1. testeur disparu → `unknownTester` ; `!core.mayContact(status, "FALLBACK_EMAIL")` (autre que `UNREACHABLE`, revenu entre-temps ou désinscrit) → `notContactable` ; sans email → `noEmail` ; campagne `DONE` ou date limite passée → `campaignOver` ;
2. **déjà envoyé** (`core.fallbackEmailSent`) : un email `SENT` existe **après le dernier message privé `SENT`**. Un testeur qui reprend avec ses messages privés toujours fermés repasse injoignable sans recevoir un second email. S'il revient vraiment sur Discord, un message passe, et un nouvel incident donnera un nouvel email ;
3. **le micro-test du lien** (`core.fallbackEmailAssignment`) :
   - un micro-test ouvert (`SENT` / `IN_PROGRESS`, non archivé) ;
   - sinon un micro-test `SCHEDULED` arrivé à échéance (même règle que `core.isDue`, sauf le statut du testeur). Il passe `SENT` avec l'email : il a été remis par email, et la page web l'accepte ;
   - sinon pas de lien : l'email explique seulement comment revenir ;
4. envoi par l'`EmailSender`, avec la clé d'idempotence Resend `fallback-email/<jobId>` : une tâche réessayée après un envoi réussi (BDD indisponible juste après) ne renvoie pas l'email. Resend garde la clé 24 h ;
5. succès : `OutboundMessage` `FALLBACK_EMAIL` `SENT` et, s'il y a lieu, l'assignment `SCHEDULED` → `SENT`, dans une transaction ;
6. échec : ligne `FAILED`. Refus de Resend (4xx sauf 429 : adresse invalide…) → `PermanentJobError`. Le reste (429, 5xx, réseau) est relancé, et pg-boss réessaie.

### 3. Envoi des emails (`apps/bot/src/email/`)

- `EmailSender` : interface comme `DmSender`. Les tests passent un faux.
- `resendEmailSender({ apiKey, from })` : `fetch` sur `POST https://api.resend.com/emails` (pas de nouvelle dépendance), en-têtes `Authorization` et `Idempotency-Key`. Texte brut seulement.
- Config (`config.ts`) : `RESEND_API_KEY` et `EMAIL_FROM` sont tous les deux présents ou tous les deux absents, comme les variables Discord. Sans eux, la tâche échoue (« email non configuré ») et reste visible, comme `requireDm`.
- Textes dans `packages/i18n` (`bot.fallbackEmail`), au tutoiement comme le bot.

### 4. « Reprendre » depuis `UNREACHABLE`

- `core` : `resume.from` = `PAUSED`, `INACTIVE`, `UNREACHABLE`. `changeTesterStatus` remet déjà `reminderCount` à 0.
- Panneau : ▶️ aussi pour un injoignable (`testerPanel`, `statusButton`).
- `bot.tester.state.UNREACHABLE` explique comment revenir.

## Fichiers

- `packages/core/src/tester-status.ts`, nouveau `packages/core/src/fallback-email.ts` (+ tests), `index.ts`
- `packages/i18n/src/fr.ts`
- `apps/bot/src/outbound.ts` (+ `outbound.int.test.ts`)
- `apps/bot/src/email/` : `sender.ts`, `resend.ts`, `message.ts`, `send-fallback-email.ts` (+ tests)
- `apps/bot/src/jobs.ts`, `index.ts`, `config.ts`, les 4 tâches et `discord/buttons/index.ts` (passer `jobs`)
- `apps/bot/src/tester/message.ts`, `discord/tester/handlers.ts`
- `apps/bot/scripts/welcome-test.ts` (`--email`)
- `.env.example`, docs : `architecture.md`, `decisions.md`, `dev-setup.md`

## Tests

- core : reprise depuis `UNREACHABLE`, `fallbackEmailSent`, `fallbackEmailAssignment`.
- bot unitaires : message de l'email, `resendEmailSender` (en-têtes, tri des erreurs), config.
- intégration :
  - 50007 simulé → `UNREACHABLE` et **une seule** tâche `fallback-email`, même avec deux refus ;
  - sans email → statut seulement, aucune tâche ;
  - tâche qui ne part pas → testeur `ACTIVE` et erreur relancée ;
  - `fallback-email` : envoi, assignment `SCHEDULED` → `SENT`, rejeu → `alreadySent`, `noEmail`, `notContactable`, refus → `FAILED` et `PermanentJobError` ;
  - reprise d'un injoignable.

Commandes : `pnpm test`, `pnpm test:int`, `pnpm lint`, `pnpm format:check`, `pnpm typecheck`.
