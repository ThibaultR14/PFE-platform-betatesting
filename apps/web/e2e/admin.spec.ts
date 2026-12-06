import { t } from "@microbeta/i18n";
import { campaignWith, sendMicroTest } from "./support/data";
import { E2E_ADMIN_DISCORD_ID } from "./support/env";
import { expect, test } from "./support/fixtures";

test("un porteur hors liste blanche reçoit une 404, sans lien Admin", async ({ page, owner }) => {
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(404);
  await expect(page.getByText(t("web.admin.subtitle"))).toHaveCount(0);
  expect(owner.id).toBeTruthy();

  await page.goto("/app");
  await expect(page.getByRole("link", { name: t("web.admin.link") })).toHaveCount(0);
});

test("sans session, /admin redirige vers la connexion", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/connexion\?callbackUrl=%2Fadmin/);
  await context.close();
});

test("un admin voit les coûts IA par porteur et les envois échoués", async ({
  page,
  owner,
  prisma,
}) => {
  await prisma.user.update({ where: { id: owner.id }, data: { discordId: E2E_ADMIN_DISCORD_ID } });
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A"]);
  await prisma.aiUsage.createMany({
    data: [
      { kind: "GENERATE", operationId: "e2e-op", costUsd: "0.120000" },
      { kind: "GENERATE", operationId: "e2e-op", costUsd: "0.030000" },
    ].map((row) => ({
      ...row,
      kind: row.kind as "GENERATE",
      userId: owner.id,
      campaignId: campaign.id,
      model: "fake",
      inputTokens: 1000,
      outputTokens: 2000,
    })),
  });
  const assignment = await sendMicroTest(prisma, campaign.id, microTests[0]!.id);
  await prisma.outboundMessage.create({
    data: {
      testerId: assignment.testerId,
      kind: "REMINDER",
      status: "FAILED",
      error: "DiscordAPIError[50007]",
    },
  });

  await page.goto("/app");
  await page.getByRole("link", { name: t("web.admin.link") }).click();
  await expect(page.getByRole("heading", { level: 1, name: t("web.admin.title") })).toBeVisible();

  const ownerRow = page.getByTestId("admin-costs").getByRole("row", { name: owner.name });
  await expect(ownerRow).toContainText("0,15 $US");
  // Deux appels, une seule opération (même operationId).
  await expect(ownerRow.getByRole("cell").nth(1)).toHaveText("1");
  await expect(ownerRow.getByRole("cell").nth(2)).toHaveText("2");

  const failedRow = page.getByTestId("admin-failed").getByRole("row").filter({
    hasText: "DiscordAPIError[50007]",
  });
  await expect(failedRow.first()).toContainText(t("web.admin.failed.kinds.REMINDER"));
  await expect(failedRow.first()).toContainText(owner.name);
});
