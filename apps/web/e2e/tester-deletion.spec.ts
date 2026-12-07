import { t } from "@microbeta/i18n";
import { campaignWith, sendMicroTest } from "./support/data";
import { E2E_ADMIN_ERASE_DISCORD_ID } from "./support/env";
import { expect, test } from "./support/fixtures";
import type { Locator } from "@playwright/test";

/**
 * Ouvre la fenêtre de confirmation. Un clic arrivé avant l'hydratation de la page (juste après
 * une navigation) est perdu : on reclique tant que la fenêtre n'est pas ouverte.
 */
async function openDialog(trigger: Locator, dialog: Locator) {
  await expect(async () => {
    if (!(await dialog.isVisible())) await trigger.click();
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

test("le porteur supprime les données d'un testeur depuis le tableau de bord", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A"]);
  const assignment = await sendMicroTest(prisma, campaign.id, microTests[0]!.id);
  await prisma.tester.update({ where: { id: assignment.testerId }, data: { displayName: "Zoé" } });
  await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: `e2e-keep-${Date.now()}`,
      displayName: "Yanis",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });

  await page.goto(`/app/campaigns/${campaign.id}/dashboard`);
  const rows = page.getByTestId("progress-row");
  await expect(rows).toHaveCount(2);

  // Annuler ne supprime rien.
  const trigger = page.getByRole("button", {
    name: t("web.dashboard.deleteTester.label", { name: "Zoé" }),
  });
  const dialog = page.getByRole("dialog", {
    name: t("web.dashboard.deleteTester.title", { name: "Zoé" }),
  });
  await openDialog(trigger, dialog);
  await dialog.getByRole("button", { name: t("web.dashboard.deleteTester.cancel") }).click();
  await expect(dialog).toBeHidden();
  await expect(rows).toHaveCount(2);

  await openDialog(trigger, dialog);
  await dialog.getByRole("button", { name: t("web.dashboard.deleteTester.confirm") }).click();
  await expect(
    page.getByText(t("web.dashboard.deleteTester.deleted", { name: "Zoé" })),
  ).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(page.getByTestId("progress-tester")).toHaveText("Yanis");
  await expect(page.getByText(t("web.dashboard.testers.total", { count: 1 }))).toBeVisible();
  expect(await prisma.tester.findUnique({ where: { id: assignment.testerId } })).toBeNull();
  expect(await prisma.assignment.findUnique({ where: { id: assignment.id } })).toBeNull();
});

test("l'admin retrouve un testeur par son id Discord et supprime toutes ses données", async ({
  page,
  owner,
  prisma,
}) => {
  await prisma.user.update({
    where: { id: owner.id },
    data: { discordId: E2E_ADMIN_ERASE_DISCORD_ID },
  });
  const discordUserId = `9${Date.now()}`.padEnd(18, "0").slice(0, 18);
  const first = await campaignWith(prisma, owner.id, ["A"]);
  const second = await campaignWith(prisma, owner.id, ["B"]);
  for (const { campaign } of [first, second]) {
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId,
        displayName: "Victor",
        source: "INVITE_LINK",
        status: "ACTIVE",
      },
    });
  }

  await page.goto("/admin");
  const field = page.getByLabel(t("web.admin.erase.field"));
  await field.fill("pas-un-id");
  await page.getByRole("button", { name: t("web.admin.erase.search") }).click();
  await expect(page.getByText(t("web.admin.erase.invalid"))).toBeVisible();

  await field.fill(discordUserId);
  await page.getByRole("button", { name: t("web.admin.erase.search") }).click();
  await expect(page).toHaveURL(new RegExp(`discord=${discordUserId}`));
  await expect(page.getByText(t("web.admin.erase.found.many", { count: 2 }))).toBeVisible();
  await expect(page.getByTestId("admin-erase").getByRole("row")).toHaveCount(3);

  const dialog = page.getByRole("dialog", { name: t("web.admin.erase.dialogTitle") });
  await openDialog(page.getByRole("button", { name: t("web.admin.erase.button") }), dialog);
  await expect(dialog).toContainText(t("web.admin.erase.dialogBody.many", { count: 2 }));
  await dialog.getByRole("button", { name: t("web.admin.erase.confirm") }).click();

  await expect(page.getByText(t("web.admin.erase.deleted.many", { count: 2 }))).toBeVisible();
  await expect(page.getByTestId("erase-none")).toBeVisible();
  expect(await prisma.tester.count({ where: { discordUserId } })).toBe(0);
});
