# Plan — #12 W8 · Lien d'invitation testeur et accord

## Objectif

Un testeur reçoit le lien d'invitation d'une campagne (`/join/<inviteCode>`). Il voit la campagne, se connecte avec Discord, lit ce qu'on fait de ses données, accepte (ou refuse). S'il accepte, il est ajouté au serveur Discord commun, un `Tester` est créé et le bot lui envoie le message d'accueil (`send-welcome`).

## Décisions

- **L'accord formel reste le bouton Discord** (décision du #23, docs/decisions.md) : la page web crée le `Tester` en `INVITED`, **sans** `consentAt`. Le clic web vaut « je veux participer et j'accepte que le bot m'écrive » ; aucun micro-test ne part avant le clic sur « J'accepte de participer » dans Discord. L'issue parlait de `consentAt` côté web : on garde la décision existante.
- **OAuth testeur séparé d'Auth.js** : Auth.js crée une session porteur (`User`), ce qu'on ne veut pas pour un testeur. Flux manuel avec la même application Discord (`AUTH_DISCORD_ID` / `SECRET`), scopes `identify guilds.join`, redirection `<AUTH_URL>/join/callback` (à ajouter dans le portail Discord) :
  1. `/join/<code>/connect` : `state` aléatoire dans un cookie httpOnly, redirection vers Discord ;
  2. `/join/callback` : vérifie `state`, échange le code, lit l'utilisateur, pose un cookie **chiffré** (`jose` `EncryptJWT`, clé dérivée de `AUTH_SECRET`, 15 min) avec l'id Discord, le nom affiché, le jeton d'accès et le code d'invitation, puis revient sur `/join/<code>`.
     Le jeton d'accès ne sert qu'à `guilds.join` ; il n'est jamais écrit en base.
- **Ajout au serveur commun par le site** (`PUT /guilds/{DISCORD_HUB_GUILD_ID}/members/{user}`, jeton du bot) au moment de l'accord. Le faire depuis le bot obligerait à passer le jeton d'accès du testeur dans une tâche pg-boss, donc à l'écrire en base. Le site a donc besoin de `DISCORD_BOT_TOKEN` et `DISCORD_HUB_GUILD_ID` (côté serveur seulement). Échec de l'ajout : rien n'est créé, message clair.
- **Accepter** (`server/invitation.ts`, `acceptInvitation`) : campagne `ACTIVE` sinon refus ; ajout au serveur ; `Tester` créé avec `upsert` sur `(campaignId, discordUserId)` (un même compte ne crée jamais deux testeurs) ; déjà inscrit `OPTED_OUT` : on ne le réinscrit pas ; testeur `INVITED` : tâche `send-welcome` (idempotente, clé anti-doublon par testeur). Le cookie est effacé.
- **Refuser** : efface le cookie, rien n'est créé.
- **Campagne en brouillon, en pause ou terminée** : la page l'explique, pas de bouton de connexion, et l'accord est refusé côté serveur.
- **Tâches depuis le site** : `@microbeta/jobs` gagne `createSenderBoss` (pg-boss sans supervision ni planification : il ne fait qu'envoyer). Instance unique par processus côté site (`server/jobs.ts`).
- **Simulation pour les tests** : `DISCORD_API=fake` remplace Discord (échange du code, utilisateur, ajout au serveur) par un faux, comme `AI_PROVIDER=fake`. Jamais actif sans cette variable.
- **Page de confidentialité** `/confidentialite` : qui traite les données, lesquelles (id et pseudo Discord, réponses, email facultatif), pourquoi, combien de temps, comment se désinscrire (`/stop`) et demander la suppression. Textes dans `packages/i18n`.
- Quotas de testeurs (Gratuit : 10) : hors scope, #19.

## Étapes

1. `core/join-session.ts` (chiffrement du cookie) + tests.
2. `jobs` : `createSenderBoss`.
3. `server/discord-oauth.ts` (vrai et faux), `server/invitation.ts` + tests d'intégration (inscription, même compte deux fois, refus, campagne en pause / terminée, désinscrit, échec de l'ajout au serveur).
4. Routes `/join/[code]/connect`, `/join/callback`, page `/join/[code]`, page `/confidentialite`, i18n. Lien d'invitation visible par le porteur (onglet Réglages).
5. E2E avec `DISCORD_API=fake`.
6. `.env.example`, `dev-setup.md`, `architecture.md`, `decisions.md`.
