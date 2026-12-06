# Plan — #18 W14 · Paiement Stripe : offre Pro

## Objectif

Une page **Mon offre** (`/app/offre`) : offre actuelle, comparaison Gratuit / Pro, « Passer à Pro » (Stripe Checkout, abonnement mensuel) et « Gérer mon abonnement » (portail client Stripe). Un webhook tient `User.plan` à jour.

## Décisions

- **Webhook idempotent par construction** : pour tout événement utile (`checkout.session.completed`, `customer.subscription.created|updated|deleted`), le serveur **relit l'abonnement chez Stripe** et recopie son état (`plan`, `stripeSubscriptionId`). Il ne déduit jamais un changement du seul contenu de l'événement. Un événement rejoué, ou des événements arrivés dans le désordre, donnent toujours le même résultat : pas de table des événements traités (donc pas de PR de schéma).
- **Plan d'après le statut** (`core.planFromSubscriptionStatus`) : `active`, `trialing`, `past_due` → PRO (Stripe relance le paiement : on ne coupe pas pendant les relances) ; tout le reste (`canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused`) → FREE. Un abonnement terminé ne repasse en FREE que s'il est celui enregistré pour le porteur (un ancien abonnement annulé n'efface pas un nouveau).
- **Signature** : `stripe.webhooks.constructEvent` sur le corps **brut** avec `STRIPE_WEBHOOK_SECRET`. Sans en-tête ou signature invalide : 400, rien n'est fait. Erreur pendant le traitement : 500, Stripe réessaie.
- **Client Stripe** : un `customer` par porteur, créé au premier passage à Pro (`metadata.userId`), enregistré sur `User.stripeCustomerId` par une mise à jour conditionnelle (deux clics ne créent pas deux clients enregistrés). Checkout : `mode: subscription`, `client_reference_id` = id du porteur, `locale: fr`.
- **Limites des offres** dans `core` (`PLAN_LIMITS`, valeurs provisoires de la SPEC) : affichées ici, appliquées par #19.
- **Prix** lu chez Stripe (`prices.retrieve`) pour ne jamais afficher un autre montant que celui facturé.
- **Simulation** : `STRIPE_API=fake` remplace Stripe pour les tests E2E (Checkout et portail reviennent sur la page), comme `AI_PROVIDER=fake`. Les tests d'intégration du webhook utilisent de **vraies signatures** (`generateTestHeaderString`) et un faux client pour la relecture de l'abonnement.

## Étapes

1. `core/billing.ts` (`planFromSubscriptionStatus`, `PLAN_LIMITS`) + tests.
2. `server/billing.ts` (client Stripe réel et simulé, Checkout, portail, traitement des événements) + tests d'intégration (souscription → PRO, annulation → FREE, rejeu, désordre, ancien abonnement).
3. Route `POST /api/stripe/webhook` + test (non signé, mauvaise signature, bonne signature).
4. Page Mon offre, lien dans l'en-tête, i18n ; E2E.
5. `.env.example`, `dev-setup.md` (Stripe CLI : `stripe listen --forward-to`), `architecture.md`, `decisions.md`.
