import "server-only";
import { syncedPlan } from "@microbeta/core";
import { getPrisma } from "@microbeta/db";
import Stripe from "stripe";

/*
 * Offre Pro avec Stripe : Checkout (souscrire), portail client (gérer, annuler), webhook (tenir
 * `User.plan` à jour). Côté serveur seulement : la clé secrète ne quitte jamais le serveur.
 *
 * Le webhook est idempotent par construction : pour chaque événement, l'abonnement est **relu chez
 * Stripe** et son état recopié. Rejouer un événement, ou en recevoir dans le désordre, donne
 * toujours le même résultat.
 */

export interface StripeSubscription {
  id: string;
  status: string;
  customerId: string;
}

/** Ce que le site demande à Stripe : permet de le simuler dans les tests. */
export interface BillingGateway {
  createCustomer(user: { id: string; name: string; email: string | null }): Promise<string>;
  checkoutUrl(params: {
    customerId: string;
    userId: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<string>;
  portalUrl(customerId: string, returnUrl: string): Promise<string>;
  retrieveSubscription(id: string): Promise<StripeSubscription>;
  /** Prix mensuel de l'offre Pro, en centimes et devise, ou `null` s'il est illisible. */
  proPrice(): Promise<{ amount: number; currency: string } | null>;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} manquante : paiement Stripe indisponible.`);
  return value;
}

const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === "string" ? value : (value?.id ?? null);

export class StripeGateway implements BillingGateway {
  private readonly stripe: Stripe;

  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {
    this.stripe = new Stripe(required(env, "STRIPE_SECRET_KEY"));
  }

  async createCustomer(user: { id: string; name: string; email: string | null }) {
    const customer = await this.stripe.customers.create({
      name: user.name,
      ...(user.email ? { email: user.email } : {}),
      metadata: { userId: user.id },
    });
    return customer.id;
  }

  async checkoutUrl({
    customerId,
    userId,
    successUrl,
    cancelUrl,
  }: Parameters<BillingGateway["checkoutUrl"]>[0]) {
    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: userId,
      line_items: [{ price: required(this.env, "STRIPE_PRICE_PRO_MONTHLY"), quantity: 1 }],
      subscription_data: { metadata: { userId } },
      success_url: successUrl,
      cancel_url: cancelUrl,
      locale: "fr",
    });
    if (!session.url) throw new Error("Stripe n'a pas renvoyé d'URL de paiement.");
    return session.url;
  }

  async portalUrl(customerId: string, returnUrl: string) {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
      locale: "fr",
    });
    return session.url;
  }

  async retrieveSubscription(id: string): Promise<StripeSubscription> {
    const subscription = await this.stripe.subscriptions.retrieve(id);
    return {
      id: subscription.id,
      status: subscription.status,
      customerId: idOf(subscription.customer) ?? "",
    };
  }

  async proPrice() {
    try {
      const price = await this.stripe.prices.retrieve(
        required(this.env, "STRIPE_PRICE_PRO_MONTHLY"),
      );
      return price.unit_amount === null
        ? null
        : { amount: price.unit_amount, currency: price.currency };
    } catch (error) {
      console.error("[billing] prix Pro illisible", error);
      return null;
    }
  }
}

/**
 * Stripe simulé (`STRIPE_API=fake`) : tests E2E et développement sans compte Stripe. Checkout et
 * portail reviennent directement sur la page Mon offre.
 */
export class FakeBillingGateway implements BillingGateway {
  async createCustomer(user: { id: string }) {
    return `cus_fake_${user.id}`;
  }
  async checkoutUrl({ successUrl }: { successUrl: string }) {
    return `${successUrl}&simulation=1`;
  }
  async portalUrl(_customerId: string, returnUrl: string) {
    return `${returnUrl}?simulation=portail`;
  }
  async retrieveSubscription(id: string): Promise<StripeSubscription> {
    return { id, status: "active", customerId: "cus_fake" };
  }
  async proPrice() {
    return { amount: 1000, currency: "eur" };
  }
}

export function billingGateway(env: NodeJS.ProcessEnv = process.env): BillingGateway {
  return env.STRIPE_API === "fake" ? new FakeBillingGateway() : new StripeGateway(env);
}

/** Vérifie la signature d'un webhook et renvoie l'événement, ou lève une erreur. */
export function verifyWebhook(body: string, signature: string, secret: string): Stripe.Event {
  // Vérification locale (HMAC), sans appel à l'API Stripe ni clé secrète.
  return Stripe.webhooks.constructEvent(body, signature, secret);
}

/**
 * Client Stripe du porteur : celui enregistré, ou un nouveau. L'enregistrement est conditionnel
 * (`stripeCustomerId` encore vide) : deux clics simultanés n'enregistrent qu'un client.
 */
export async function ensureCustomer(
  owner: { id: string; name: string; email: string | null },
  gateway: BillingGateway,
): Promise<string> {
  const prisma = getPrisma();
  const existing = await prisma.user.findUniqueOrThrow({
    where: { id: owner.id },
    select: { stripeCustomerId: true },
  });
  if (existing.stripeCustomerId) return existing.stripeCustomerId;

  const customerId = await gateway.createCustomer(owner);
  const { count } = await prisma.user.updateMany({
    where: { id: owner.id, stripeCustomerId: null },
    data: { stripeCustomerId: customerId },
  });
  if (count === 1) return customerId;
  // Un autre clic a enregistré son client entre-temps : on garde celui-là.
  const winner = await prisma.user.findUniqueOrThrow({
    where: { id: owner.id },
    select: { stripeCustomerId: true },
  });
  return winner.stripeCustomerId ?? customerId;
}

export type WebhookOutcome =
  | { status: "synced"; userId: string; plan: "FREE" | "PRO" }
  | { status: "unchanged"; userId: string }
  | { status: "ignored"; reason: string };

/** Le porteur d'un abonnement : par l'id du porteur s'il est connu, sinon par le client Stripe. */
async function findSubscriber(userId: string | null, customerId: string) {
  const prisma = getPrisma();
  const select = {
    id: true,
    plan: true,
    stripeCustomerId: true,
    stripeSubscriptionId: true,
  } as const;
  if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select });
    if (user) return user;
  }
  return customerId
    ? prisma.user.findUnique({ where: { stripeCustomerId: customerId }, select })
    : null;
}

/**
 * Traite un événement Stripe vérifié. Seuls les événements d'abonnement comptent ; les autres
 * sont ignorés (réponse 200, Stripe n'a rien à renvoyer).
 */
export async function handleStripeEvent(
  event: Stripe.Event,
  gateway: BillingGateway,
): Promise<WebhookOutcome> {
  let subscriptionId: string | null;
  let userId: string | null;

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode !== "subscription")
        return { status: "ignored", reason: "paiement hors abonnement" };
      subscriptionId = idOf(session.subscription);
      userId = session.client_reference_id;
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      subscriptionId = event.data.object.id;
      userId = event.data.object.metadata?.userId ?? null;
      break;
    default:
      return { status: "ignored", reason: event.type };
  }
  if (!subscriptionId) return { status: "ignored", reason: "pas d'abonnement" };

  // La source de vérité : l'abonnement tel qu'il est maintenant chez Stripe.
  const subscription = await gateway.retrieveSubscription(subscriptionId);
  const user = await findSubscriber(userId, subscription.customerId);
  if (!user) return { status: "ignored", reason: "porteur inconnu" };

  const next = syncedPlan(user, subscription);
  const customerChanged =
    subscription.customerId && user.stripeCustomerId !== subscription.customerId;
  if (!next && !customerChanged) return { status: "unchanged", userId: user.id };

  await getPrisma().user.update({
    where: { id: user.id },
    data: {
      ...(next ?? {}),
      ...(customerChanged ? { stripeCustomerId: subscription.customerId } : {}),
    },
  });
  return next
    ? { status: "synced", userId: user.id, plan: next.plan }
    : { status: "unchanged", userId: user.id };
}

/**
 * Réception d'un webhook : signature vérifiée sur le corps brut, puis traitement.
 * 400 sans signature ou avec une signature invalide (rien n'est fait) ; 500 si le traitement
 * échoue (Stripe réessaiera) ; 200 sinon, y compris pour un événement ignoré.
 */
export async function receiveStripeWebhook(
  body: string,
  signature: string | null,
  { secret, gateway }: { secret: string; gateway: BillingGateway },
): Promise<{ status: 200 | 400 | 500; outcome?: WebhookOutcome }> {
  if (!signature) return { status: 400 };
  let event: Stripe.Event;
  try {
    event = verifyWebhook(body, signature, secret);
  } catch {
    return { status: 400 };
  }
  try {
    return { status: 200, outcome: await handleStripeEvent(event, gateway) };
  } catch (error) {
    console.error(`[billing] webhook ${event.id} (${event.type}) non traité`, error);
    return { status: 500 };
  }
}
