import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

test("Gratuit : le lancement d'une 2e campagne est refusé, avec le lien vers l'offre Pro", async ({
  page,
  owner,
  prisma,
}) => {
  const running = await campaignWith(prisma, owner.id, ["En cours"]);
  await prisma.campaign.update({ where: { id: running.campaign.id }, data: { status: "ACTIVE" } });
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await prisma.question.create({
    data: { microTestId: microTests[0]!.id, position: 0, type: "YESNO", prompt: "Facile ?" },
  });

  await page.goto("/app/campaigns");
  await expect(page.getByTestId("quota-activeCampaigns")).toContainText(
    t("web.quota.usage", { used: 1, limit: 1 }),
  );
  await expect(page.getByTestId("quota-aiGenerationsPerMonth")).toContainText(
    t("web.quota.usage", { used: 0, limit: 3 }),
  );

  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("button", { name: t("web.campaign.actions.launch") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("web.campaign.actions.confirm.launch.submit") })
    .click();

  const alert = page.getByTestId("quota-reached");
  await expect(alert).toContainText(t("web.quota.refused.activeCampaigns"));
  expect((await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } })).status).toBe(
    "DRAFT",
  );

  await alert.getByRole("link", { name: t("web.quota.upgrade") }).click();
  await expect(page).toHaveURL(/\/app\/offre$/);
  await expect(page.getByTestId("quota-activeCampaigns")).toContainText(
    t("web.quota.usage", { used: 1, limit: 1 }),
  );
});

test("Gratuit : génération IA refusée une fois les 3 opérations du mois utilisées", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await prisma.aiUsage.createMany({
    data: [1, 2, 3].map((i) => ({
      userId: owner.id,
      kind: "GENERATE" as const,
      operationId: `e2e-${owner.id}-${i}`,
      model: "fake",
      inputTokens: 1,
      outputTokens: 1,
      costUsd: 0,
    })),
  });

  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await expect(page.getByTestId("quota-aiGenerationsPerMonth")).toContainText(
    t("web.quota.reachedShort.aiGenerationsPerMonth"),
  );
  await page.getByRole("button", { name: t("web.generation.open") }).click();
  await page.getByRole("button", { name: t("web.generation.submit") }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("quota-reached")).toContainText(
    t("web.quota.refused.aiGenerationsPerMonth"),
  );
  await expect(dialog.getByRole("link", { name: t("web.quota.upgrade") })).toBeVisible();
  expect(await prisma.microTest.count({ where: { campaignId: campaign.id } })).toBe(0);
});

test("Pro : pas de lien vers l'offre Pro quand une limite est atteinte", async ({
  page,
  owner,
  prisma,
}) => {
  await prisma.user.update({ where: { id: owner.id }, data: { plan: "PRO" } });
  const { campaign } = await campaignWith(prisma, owner.id, ["A"]);
  await prisma.tester.createMany({
    data: Array.from({ length: 100 }, (_, i) => ({
      campaignId: campaign.id,
      discordUserId: `e2e-${owner.id}-${i}`,
      displayName: `T${i}`,
      source: "INVITE_LINK" as const,
    })),
  });

  await page.goto(`/app/campaigns/${campaign.id}/dashboard`);
  const meter = page.getByTestId("quota-testersPerCampaign");
  await expect(meter).toContainText(t("web.quota.usage", { used: 100, limit: 100 }));
  await expect(meter).toContainText(t("web.quota.reachedShort.testersPerCampaign"));
  await expect(meter.getByTestId("quota-upgrade")).toHaveCount(0);
});
