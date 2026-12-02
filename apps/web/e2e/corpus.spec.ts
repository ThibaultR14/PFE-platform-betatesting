import type { PrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures";

/** Une campagne du porteur, avec des micro-tests aux titres donnés (positions 0, 1, 2…). */
async function campaignWith(prisma: PrismaClient, ownerId: string, titles: string[]) {
  const campaign = await prisma.campaign.create({
    data: {
      ownerId,
      name: "Appli de covoiturage",
      productDescription: "Une appli de covoiturage entre étudiants.",
      inviteCode: `E2E${Date.now()}${Math.floor(Math.random() * 1000)}`,
    },
  });
  const microTests = [];
  for (const [position, title] of titles.entries()) {
    microTests.push(
      await prisma.microTest.create({ data: { campaignId: campaign.id, position, title } }),
    );
  }
  return { campaign, microTests };
}

const corpusTitles = (page: Page) => page.getByTestId("microtest-title").allTextContents();

test("ajouter des micro-tests au corpus", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}`);
  await expect(page).toHaveURL(new RegExp(`/app/campaigns/${campaign.id}/corpus$`));
  await expect(page.getByText(t("web.corpus.empty"))).toBeVisible();

  for (const [title, minutes] of [
    ["Première impression", "5"],
    ["Inscription", "8"],
  ] as const) {
    await page.getByRole("button", { name: t("web.corpus.add") }).click();
    const dialog = page.getByRole("dialog", { name: t("web.corpus.form.addTitle") });
    await dialog.getByLabel(t("web.corpus.form.fields.title.label")).fill(title);
    await dialog.getByLabel(t("web.corpus.form.fields.estimatedMinutes.label")).fill(minutes);
    await dialog.getByRole("button", { name: t("web.corpus.form.submitAdd") }).click();
    await expect(dialog).toBeHidden();
  }

  await expect.poll(() => corpusTitles(page)).toEqual(["Première impression", "Inscription"]);
  await expect(page.getByTestId("corpus-summary")).toHaveText(
    t("web.corpus.summary.many", { count: 2, total: 13 }),
  );
});

test("une saisie invalide affiche l'erreur sous le champ", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("button", { name: t("web.corpus.add") }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(t("web.corpus.form.fields.estimatedMinutes.label")).fill("90");
  await dialog.getByRole("button", { name: t("web.corpus.form.submitAdd") }).click();

  await expect(dialog.getByText(t("web.corpus.form.errors.required"))).toBeVisible();
  await expect(
    dialog.getByText(t("web.corpus.form.errors.outOfRange", { min: 1, max: 30 })),
  ).toBeVisible();
  await expect(dialog.getByLabel(t("web.corpus.form.fields.title.label"))).toHaveAttribute(
    "aria-invalid",
    "true",
  );
});

test("réordonner au clavier : l'ordre tient après rechargement", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["A", "B", "C"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await expect.poll(() => corpusTitles(page)).toEqual(["A", "B", "C"]);

  await page.getByRole("button", { name: t("web.corpus.card.move", { title: "C" }) }).focus();
  // Entre deux touches, attendre l'annonce du lecteur d'écran : dnd-kit a fini le déplacement.
  const announce = (key: "start" | "over", position: number) =>
    expect(
      page.getByRole("status").filter({
        hasText: t(`web.corpus.dnd.${key}`, { title: "C", position, total: 3 }),
      }),
    ).toHaveCount(1);
  await page.keyboard.press("Space");
  await announce("start", 3);
  await page.keyboard.press("ArrowUp");
  await announce("over", 2);
  await page.keyboard.press("ArrowUp");
  await announce("over", 1);
  await page.keyboard.press("Space");
  await expect.poll(() => corpusTitles(page)).toEqual(["C", "A", "B"]);

  // Attendre l'enregistrement, puis recharger.
  await expect
    .poll(async () =>
      (
        await prisma.microTest.findMany({
          where: { campaignId: campaign.id },
          orderBy: { position: "asc" },
        })
      ).map((mt) => mt.title),
    )
    .toEqual(["C", "A", "B"]);
  await page.reload();
  await expect.poll(() => corpusTitles(page)).toEqual(["C", "A", "B"]);
});

test("modifier un micro-test", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["A"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("button", { name: t("web.corpus.card.editLabel", { title: "A" }) }).click();

  const dialog = page.getByRole("dialog", { name: t("web.corpus.form.editTitle") });
  await dialog.getByLabel(t("web.corpus.form.fields.title.label")).fill("Inscription");
  await dialog.getByLabel(t("web.corpus.form.fields.instructions.label")).fill("Créez un compte.");
  await dialog.getByRole("button", { name: t("web.corpus.form.submitEdit") }).click();

  await expect(dialog).toBeHidden();
  await expect.poll(() => corpusTitles(page)).toEqual(["Inscription"]);
  await expect(page.getByText("Créez un compte.")).toBeVisible();
});

test("supprimer un micro-test jamais envoyé l'efface", async ({ page, owner, prisma }) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A", "B"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page
    .getByRole("button", { name: t("web.corpus.card.removeLabel", { title: "A" }) })
    .click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(t("web.corpus.remove.deleteBody"))).toBeVisible();
  await dialog.getByRole("button", { name: t("web.corpus.remove.confirmDelete") }).click();

  await expect.poll(() => corpusTitles(page)).toEqual(["B"]);
  await expect(page.getByTestId("archived-list")).toHaveCount(0);
  expect(await prisma.microTest.findUnique({ where: { id: microTests[0]!.id } })).toBeNull();
});

test("supprimer un micro-test déjà envoyé l'archive", async ({ page, owner, prisma }) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A", "B"]);
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: "e2e-tester",
      displayName: "Alice",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: microTests[0]!.id,
      status: "SENT",
      scheduledAt: new Date(),
      sentAt: new Date(),
    },
  });

  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await expect(page.getByText(t("web.corpus.card.sentOne"))).toBeVisible();
  await page
    .getByRole("button", { name: t("web.corpus.card.removeLabel", { title: "A" }) })
    .click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(t("web.corpus.remove.archiveBody"))).toBeVisible();
  await dialog.getByRole("button", { name: t("web.corpus.remove.confirmArchive") }).click();

  await expect.poll(() => corpusTitles(page)).toEqual(["B"]);
  await expect(page.getByTestId("archived-list").getByText("A", { exact: true })).toBeVisible();
  const stored = await prisma.microTest.findUniqueOrThrow({ where: { id: microTests[0]!.id } });
  expect(stored.archivedAt).not.toBeNull();
});

test("la campagne d'un autre porteur renvoie une 404", async ({ page, owner, prisma }) => {
  expect(owner.id).toBeTruthy();
  const other = await prisma.user.create({
    data: { discordId: `e2e-other-${Date.now()}`, name: "Autre" },
  });
  try {
    const { campaign } = await campaignWith(prisma, other.id, ["Secret"]);
    const response = await page.goto(`/app/campaigns/${campaign.id}/corpus`);
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Secret")).toHaveCount(0);
  } finally {
    await prisma.user.delete({ where: { id: other.id } });
  }
});
