/*
 * Offres Gratuit et Pro (SPEC). Les limites sont provisoires : à ajuster d'après les vrais usages
 * (`AiUsage`). Elles sont affichées sur la page Mon offre et appliquées par #19.
 */

export type Plan = "FREE" | "PRO";

export const PLAN_LIMITS: Record<
  Plan,
  { activeCampaigns: number; testersPerCampaign: number; aiGenerationsPerMonth: number }
> = {
  FREE: { activeCampaigns: 1, testersPerCampaign: 10, aiGenerationsPerMonth: 3 },
  PRO: { activeCampaigns: 5, testersPerCampaign: 100, aiGenerationsPerMonth: 50 },
};

/**
 * Statuts d'abonnement Stripe qui donnent l'offre Pro. `past_due` en fait partie : Stripe relance
 * le paiement pendant quelques jours, on ne coupe pas l'accès pendant ce temps. Tout le reste
 * (`canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused`, inconnu) donne Gratuit.
 */
const PRO_STATUSES: ReadonlySet<string> = new Set(["active", "trialing", "past_due"]);

export function planFromSubscriptionStatus(status: string): Plan {
  return PRO_STATUSES.has(status) ? "PRO" : "FREE";
}

/**
 * Nouvel état du porteur d'après l'abonnement relu chez Stripe. Un abonnement qui ne donne pas
 * Pro ne fait repasser en Gratuit que s'il est celui enregistré (ou s'il n'y en a pas) : un ancien
 * abonnement annulé n'efface pas un abonnement plus récent. `null` : rien à changer.
 */
export function syncedPlan(
  current: { plan: Plan; stripeSubscriptionId: string | null },
  subscription: { id: string; status: string },
): { plan: Plan; stripeSubscriptionId: string | null } | null {
  const plan = planFromSubscriptionStatus(subscription.status);
  if (plan === "PRO") {
    return current.plan === "PRO" && current.stripeSubscriptionId === subscription.id
      ? null
      : { plan: "PRO", stripeSubscriptionId: subscription.id };
  }
  if (current.stripeSubscriptionId !== null && current.stripeSubscriptionId !== subscription.id) {
    return null;
  }
  return current.plan === "FREE" && current.stripeSubscriptionId === null
    ? null
    : { plan: "FREE", stripeSubscriptionId: null };
}
