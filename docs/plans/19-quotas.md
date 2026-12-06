# Plan — #19 W15 · Quotas Gratuit et Pro

## Objectif

Appliquer côté serveur les limites de `core.PLAN_LIMITS` (campagnes actives, testeurs par campagne, opérations IA par mois), refuser l'action avec un message et un lien vers **Mon offre** quand une limite est atteinte, et montrer la consommation (`QuotaMeter`).

## Décisions

- **Campagne « active » = `ACTIVE` ou `PAUSED`** : une pause ne libère pas de place (sinon on jonglerait entre pause et reprise). Seul le **lancement** fait monter le compte : c'est le seul point vérifié (dans la transaction du lancement, après verrouillage du porteur, `FOR UPDATE` sur `User`, pour que deux lancements simultanés ne dépassent pas). Pour libérer une place : terminer une campagne.
- **Brouillons illimités** : la création d'une campagne ne consomme rien (la SPEC limite les campagnes _actives_). La jauge est sur la liste des campagnes, juste avant le bouton « Nouvelle campagne ».
- **Testeurs par campagne** : tous les testeurs de la campagne sauf les désinscrits (`OPTED_OUT`). Vérifié à l'inscription (`acceptInvitation`) avant l'ajout au serveur commun, puis revérifié au moment de créer le testeur, campagne verrouillée. La page d'invitation affiche « campagne complète ». Le bot (mode serveur du porteur, #29) réutilisera `core.canAdd`.
- **Opérations IA par mois** : « Générer le corpus » et « Découper avec l'IA » comptent tous les deux. Une opération = un clic : ses appels (premier + nouvelle tentative) partagent un `AiUsage.operationId` (PR de schéma #64), on compte les `operationId` distincts (les anciennes lignes sans id comptent chacune pour une). Mois calendaire à l'heure de Paris. Une opération ratée compte (elle a été facturée).
- **Concurrence IA** : la vérification se fait avant l'appel (qui dure jusqu'à une minute, on ne garde pas de verrou pendant). Deux clics simultanés sur deux campagnes peuvent dépasser d'une opération : accepté, coût négligeable.
- **Passage de Pro à Gratuit** : rien n'est coupé (campagnes et testeurs restent), seules les nouvelles actions au-delà de la limite sont refusées.
- **Message** : `quotaReached` avec le type de limite ; l'UI affiche le texte et un lien « Voir l'offre Pro » vers `/app/offre` (porteur Gratuit) — un porteur Pro voit seulement le message.

## Étapes

1. `core/quota.ts` : `quotaStatus`, `canAdd`, `QUOTA_CAMPAIGN_STATUSES`, `UNCOUNTED_TESTER_STATUS`, `countOperations`, `monthStart`/`nextMonthStart` (Europe/Paris) + tests FREE et PRO pour chaque limite.
2. `server/quota.ts` : compteurs (`activeCampaignCount`, `testerCount`, `aiOperationsThisMonth`, `ownerQuotas`) ; `recordAiUsage` prend un `operationId`.
3. Application : `changeCampaignStatus` (launch), `acceptInvitation` (+ `getInvitation.full`), `generateCampaignCorpus`, `proposeSplit` → `quotaReached`. Tests d'intégration.
4. UI : `QuotaMeter` (composant), `QuotaReached` (texte + lien), dans la liste des campagnes, le tableau de bord (testeurs), Mon offre, les fenêtres Générer / Découper, l'en-tête de campagne (lancement), la page d'invitation (complète). i18n.
5. E2E : lancement refusé pour un porteur Gratuit qui a déjà une campagne active.
6. docs : `decisions.md`, `architecture.md`, `design.md` (QuotaMeter).
