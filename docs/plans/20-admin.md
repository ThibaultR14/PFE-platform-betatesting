# Plan — #20 W16 · Admin : coûts IA et suivi

## Objectif

Une page `/admin`, réservée aux comptes Discord de la liste blanche, qui montre le coût IA (total, mois en cours, par porteur et par mois) et les envois échoués (`OutboundMessage`).

## Décisions

- **Liste blanche** : variable `ADMIN_DISCORD_IDS` (ids Discord séparés par des virgules ou des espaces), lue côté serveur. Vide ou absente : personne n'est admin. Un admin est un porteur connecté (Discord OAuth) dont le `discordId` est dans la liste, relu en BDD à chaque rendu (`requireAdmin`), pas d'après le cookie.
- **Non-admin** : `notFound()` (404), pour ne pas révéler que la page existe. Sans session : le proxy redirige vers la connexion, comme `/app`.
- **Agrégats en SQL** (`GROUP BY` mois et porteur) : le volume de `AiUsage` grandit, on ne le charge pas en mémoire. Mois à l'heure de Paris, comme le quota. Coûts gardés en `Decimal` jusqu'à l'affichage (pas d'addition de flottants).
- **Contenu** :
  - en-tête : coût total, coût du mois en cours, opérations IA du mois, envois échoués (total et 7 derniers jours) ;
  - tableau par mois (sous-total du mois), puis par porteur : offre, opérations, appels, tokens, coût ;
  - les 20 derniers envois échoués : date, type, campagne, porteur, erreur. Pas de pseudo ni d'email du testeur (inutile pour le suivi).
- **Lien « Admin »** dans l'en-tête de l'espace porteur, visible seulement pour un admin.

## Étapes

1. `core/admin.ts` : `parseAdminDiscordIds`, `isAdminDiscordId` + tests.
2. `server/admin.ts` : `adminDiscordIds`, `isAdmin`, `requireAdmin`, `aiCostsByMonth`, `adminTotals`, `recentFailedSends` + tests d'intégration (totaux = lignes `AiUsage` du seed, regroupement par mois et par porteur, envois échoués).
3. Page `/admin` (layout + page), proxy étendu à `/admin`, lien dans l'en-tête, i18n.
4. E2E : non-admin → 404, admin → totaux affichés.
5. `.env.example`, `dev-setup.md`, `architecture.md`, `decisions.md`.
