import { createPrismaClient } from "@microbeta/db";
import Stripe from "stripe";
import { afterAll, describe, expect, it } from "vitest";
import {
  ensureCustomer,
  receiveStripeWebhook,
  type BillingGateway,
  type StripeSubscription,
} from "./billing";
import { upsertOwner } from "./owner";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "whsec_test_secret_des_webhooks";
const ownerIds: string[] = [];

async function owner() {
  const o = await upsertOwner({
    discordId: `1${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: "lea@example.com",
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(o.id);
  return o;
}

/** Faux Stripe : l'état des abonnements est celui qu'on lui donne, et il compte les clients créés. */
function fakeStripe(subscriptions: Record<string, StripeSubscription> = {}) {
  let customers = 0;
  const gateway: BillingGateway = {
    async createCustomer() {
      customers++;
      return `cus_${Date.now()}${Math.random()}`;
    },
    async checkoutUrl() {
      return "https://checkout.example";
    },
    async portalUrl() {
      return "https://portal.example";
    },
    async retrieveSubscription(id) {
      const sub = subscriptions[id];
      if (!sub) throw new Error(`abonnement ${id} inconnu`);
      return sub;
    },
    async proPrice() {
      return null;
    },
  };
  return { gateway, subscriptions, customers: () => customers };
}

/** Un événement signé comme Stripe le fait (vraie signature, secret de test). */
function signed(type: string, object: Record<string, unknown>) {
  const body = JSON.stringify({
    id: `evt_${Math.random()}`,
    object: "event",
    type,
    created: Math.floor(Date.now() / 1000),
    data: { object },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: SECRET });
  return { body, signature };
}

const send = (event: { body: string; signature: string | null }, gateway: BillingGateway) =>
  receiveStripeWebhook(event.body, event.signature, { secret: SECRET, gateway });

const userPlan = (id: string) =>
  prisma.user.findUniqueOrThrow({
    where: { id },
    select: { plan: true, stripeCustomerId: true, stripeSubscriptionId: true },
  });

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("webhook Stripe", () => {
  it("souscrire passe en PRO, annuler repasse en FREE", async () => {
    const o = await owner();
    const stripe = fakeStripe({ sub_1: { id: "sub_1", status: "active", customerId: "cus_lea1" } });
    const checkout = signed("checkout.session.completed", {
      object: "checkout.session",
      mode: "subscription",
      client_reference_id: o.id,
      customer: "cus_lea1",
      subscription: "sub_1",
    });

    expect(await send(checkout, stripe.gateway)).toMatchObject({
      status: 200,
      outcome: { status: "synced", plan: "PRO" },
    });
    expect(await userPlan(o.id)).toEqual({
      plan: "PRO",
      stripeCustomerId: "cus_lea1",
      stripeSubscriptionId: "sub_1",
    });

    // Annulation dans le portail : Stripe envoie customer.subscription.deleted.
    stripe.subscriptions.sub_1 = { id: "sub_1", status: "canceled", customerId: "cus_lea1" };
    const deleted = signed("customer.subscription.deleted", {
      object: "subscription",
      id: "sub_1",
      metadata: {},
    });
    expect(await send(deleted, stripe.gateway)).toMatchObject({
      status: 200,
      outcome: { plan: "FREE" },
    });
    expect(await userPlan(o.id)).toEqual({
      plan: "FREE",
      stripeCustomerId: "cus_lea1",
      stripeSubscriptionId: null,
    });
  });

  it("un webhook rejoué deux fois n'a pas d'effet de bord", async () => {
    const o = await owner();
    const stripe = fakeStripe({ sub_2: { id: "sub_2", status: "active", customerId: "cus_lea2" } });
    const event = signed("checkout.session.completed", {
      object: "checkout.session",
      mode: "subscription",
      client_reference_id: o.id,
      customer: "cus_lea2",
      subscription: "sub_2",
    });
    await send(event, stripe.gateway);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: o.id } });
    expect(await send(event, stripe.gateway)).toMatchObject({
      status: 200,
      outcome: { status: "unchanged" },
    });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: o.id } })).toEqual(before);
  });

  it("événements dans le désordre : l'état relu chez Stripe l'emporte", async () => {
    const o = await owner();
    await prisma.user.update({ where: { id: o.id }, data: { stripeCustomerId: "cus_lea3" } });
    // L'abonnement est déjà annulé quand l'ancien « created » arrive enfin.
    const stripe = fakeStripe({
      sub_3: { id: "sub_3", status: "canceled", customerId: "cus_lea3" },
    });
    await send(
      signed("customer.subscription.created", {
        object: "subscription",
        id: "sub_3",
        metadata: {},
      }),
      stripe.gateway,
    );
    expect((await userPlan(o.id)).plan).toBe("FREE");
  });

  it("un ancien abonnement annulé n'efface pas le nouveau", async () => {
    const o = await owner();
    await prisma.user.update({
      where: { id: o.id },
      data: { plan: "PRO", stripeCustomerId: "cus_lea4", stripeSubscriptionId: "sub_new" },
    });
    const stripe = fakeStripe({
      sub_old: { id: "sub_old", status: "canceled", customerId: "cus_lea4" },
    });
    await send(
      signed("customer.subscription.deleted", {
        object: "subscription",
        id: "sub_old",
        metadata: {},
      }),
      stripe.gateway,
    );
    expect(await userPlan(o.id)).toMatchObject({ plan: "PRO", stripeSubscriptionId: "sub_new" });
  });

  it("webhook non signé ou mal signé : rejeté, rien n'est fait", async () => {
    const o = await owner();
    const stripe = fakeStripe({ sub_5: { id: "sub_5", status: "active", customerId: "cus_lea5" } });
    const event = signed("checkout.session.completed", {
      object: "checkout.session",
      mode: "subscription",
      client_reference_id: o.id,
      customer: "cus_lea5",
      subscription: "sub_5",
    });
    expect(await send({ body: event.body, signature: null }, stripe.gateway)).toEqual({
      status: 400,
    });
    const forged = Stripe.webhooks.generateTestHeaderString({
      payload: event.body,
      secret: "whsec_autre",
    });
    expect(await send({ body: event.body, signature: forged }, stripe.gateway)).toEqual({
      status: 400,
    });
    // Corps modifié après signature (ex. un autre porteur glissé dedans).
    expect(
      await send(
        { body: event.body.replace("cus_lea5", "cus_pirate"), signature: event.signature },
        stripe.gateway,
      ),
    ).toEqual({ status: 400 });
    expect((await userPlan(o.id)).plan).toBe("FREE");
  });

  it("un événement inconnu est accepté et ignoré ; une erreur de traitement donne 500", async () => {
    const stripe = fakeStripe();
    expect(await send(signed("invoice.paid", { object: "invoice" }), stripe.gateway)).toMatchObject(
      {
        status: 200,
        outcome: { status: "ignored" },
      },
    );
    // Abonnement introuvable chez Stripe : 500, Stripe réessaiera.
    expect(
      await send(
        signed("customer.subscription.updated", {
          object: "subscription",
          id: "sub_x",
          metadata: {},
        }),
        stripe.gateway,
      ),
    ).toEqual({ status: 500 });
  });
});

describe("ensureCustomer", () => {
  it("crée le client Stripe une fois, et le réutilise", async () => {
    const o = await owner();
    const stripe = fakeStripe();
    const [a, b] = await Promise.all([
      ensureCustomer(o, stripe.gateway),
      ensureCustomer(o, stripe.gateway),
    ]);
    expect(a).toBe(b);
    expect((await userPlan(o.id)).stripeCustomerId).toBe(a);
    expect(await ensureCustomer(o, stripe.gateway)).toBe(a);
  });
});
