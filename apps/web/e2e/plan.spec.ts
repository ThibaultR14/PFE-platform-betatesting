import { t } from "@microbeta/i18n";
import Stripe from "stripe";
import { E2E_STRIPE_WEBHOOK_SECRET } from "./support/env";
import { expect, test } from "./support/fixtures";

// Stripe est simulé (STRIPE_API=fake) : Checkout et portail reviennent sur la page.

test("un porteur Gratuit voit les offres et passe par Checkout", async ({
  page,
  owner,
  prisma,
}) => {
  await page.goto("/app/offre");
  await expect(page.getByTestId("current-plan")).toHaveText(
    t("web.plan.current", { plan: t("web.plan.names.FREE") }),
  );
  await expect(page.getByTestId("plan-PRO")).toContainText(
    t("web.plan.pricePro", { price: "10 €" }),
  );
  await expect(page.getByTestId("plan-FREE")).toContainText(
    t("web.plan.limits.activeCampaignsOne"),
  );

  await page.getByRole("button", { name: t("web.plan.upgrade") }).click();
  await expect(page).toHaveURL(/\/app\/offre\?etat=merci/);
  await expect(page.getByText(t("web.plan.returned.success"))).toBeVisible();
  // Le client Stripe est enregistré ; l'offre, elle, n'est changée que par le webhook.
  const user = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
  expect(user.stripeCustomerId).toBe(`cus_fake_${owner.id}`);
  expect(user.plan).toBe("FREE");
});

test("le webhook signé passe le porteur en Pro ; non signé, il est rejeté", async ({
  page,
  owner,
  prisma,
}) => {
  const body = JSON.stringify({
    id: "evt_e2e",
    object: "event",
    type: "checkout.session.completed",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        object: "checkout.session",
        mode: "subscription",
        client_reference_id: owner.id,
        customer: `cus_fake_${owner.id}`,
        subscription: `sub_e2e_${owner.id}`,
      },
    },
  });

  const unsigned = await page.request.post("/api/stripe/webhook", { data: body });
  expect(unsigned.status()).toBe(400);
  expect((await prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).plan).toBe("FREE");

  const signature = Stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: E2E_STRIPE_WEBHOOK_SECRET,
  });
  for (let i = 0; i < 2; i++) {
    // Envoyé deux fois, comme un rejeu de Stripe : même résultat.
    const response = await page.request.post("/api/stripe/webhook", {
      data: body,
      headers: { "stripe-signature": signature, "content-type": "application/json" },
    });
    expect(response.status()).toBe(200);
  }
  expect(await prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).toMatchObject({
    plan: "PRO",
    stripeSubscriptionId: `sub_e2e_${owner.id}`,
  });

  await page.goto("/app/offre");
  await expect(page.getByTestId("current-plan")).toHaveText(
    t("web.plan.current", { plan: t("web.plan.names.PRO") }),
  );
  await page.getByRole("button", { name: t("web.plan.manage") }).click();
  await expect(page).toHaveURL(/\/app\/offre\?simulation=portail/);
});
