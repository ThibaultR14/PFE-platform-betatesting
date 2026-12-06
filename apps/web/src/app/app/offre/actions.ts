"use server";

import { redirect } from "next/navigation";
import { billingGateway, ensureCustomer } from "@/server/billing";
import { requireOwner } from "@/server/session";

/** URL publique du site, pour les retours de Stripe. */
const siteUrl = () => (process.env.AUTH_URL || process.env.PUBLIC_WEB_URL || "").replace(/\/$/, "");

/** « Passer à Pro » : session Stripe Checkout (abonnement mensuel), puis redirection. */
export async function upgradeAction() {
  const owner = await requireOwner();
  const gateway = billingGateway();
  if (owner.plan === "PRO") redirect("/app/offre");
  let url: string;
  try {
    const customerId = await ensureCustomer(owner, gateway);
    url = await gateway.checkoutUrl({
      customerId,
      userId: owner.id,
      successUrl: `${siteUrl()}/app/offre?etat=merci`,
      cancelUrl: `${siteUrl()}/app/offre?etat=annule`,
    });
  } catch (error) {
    console.error("[billing] Checkout indisponible", error);
    redirect("/app/offre?etat=indisponible");
  }
  redirect(url);
}

/** « Gérer mon abonnement » : portail client Stripe (factures, carte, annulation). */
export async function manageAction() {
  const owner = await requireOwner();
  const gateway = billingGateway();
  let url: string;
  try {
    const customerId = await ensureCustomer(owner, gateway);
    url = await gateway.portalUrl(customerId, `${siteUrl()}/app/offre`);
  } catch (error) {
    console.error("[billing] portail indisponible", error);
    redirect("/app/offre?etat=indisponible");
  }
  redirect(url);
}
