import type { PrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

/** Ajoute `n` questions « <préfixe> 1 », « <préfixe> 2 »… au micro-test. */
async function addQuestions(prisma: PrismaClient, microTestId: string, prefix: string, n: number) {
  for (let i = 0; i < n; i++) {
    await prisma.question.create({
      data: { microTestId, position: i, type: "RATING", prompt: `${prefix} ${i + 1}` },
    });
  }
}

test("découper le corpus avec l'IA : avant / après, puis brouillon modifiable", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Tout le parcours"]);
  await addQuestions(prisma, microTests[0]!.id, "Q", 8);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await page.getByRole("button", { name: t("web.split.open") }).click();
  const dialog = page.getByRole("dialog", { name: t("web.split.title") });
  await expect(dialog.getByText(t("web.split.scope", { count: 8, microTests: 1 }))).toBeVisible();
  await dialog.getByRole("button", { name: t("web.split.submit") }).click();

  // Avant / après : mêmes questions, rangées autrement.
  const before = dialog.getByTestId("split-before");
  const after = dialog.getByTestId("split-after");
  await expect(before.getByTestId("split-microtest-title")).toHaveText(["Tout le parcours"]);
  await expect(after.getByTestId("split-microtest-title")).toHaveText(["Étape 1", "Étape 2"]);
  await expect(after.getByTestId("split-question")).toHaveCount(8);
  // Rien n'est enregistré avant d'appliquer.
  expect(await prisma.microTest.count({ where: { campaignId: campaign.id } })).toBe(1);

  await dialog.getByRole("button", { name: t("web.split.apply") }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(t("web.split.done", { count: 2 }))).toBeVisible();
  await expect(page.getByTestId("microtest-title")).toHaveText(["Étape 1", "Étape 2"]);

  // Le brouillon s'ouvre dans l'éditeur de questions.
  await page.getByRole("link", { name: "Étape 2" }).click();
  await expect(page.getByTestId("question-prompt")).toHaveText(["Q 5", "Q 6", "Q 7", "Q 8"]);

  const usage = await prisma.aiUsage.findFirstOrThrow({ where: { campaignId: campaign.id } });
  expect(usage).toMatchObject({ userId: owner.id, kind: "SPLIT", model: "fake" });
});

test("sous 3 questions, le découpage explique pourquoi il est impossible", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Court"]);
  await addQuestions(prisma, microTests[0]!.id, "Q", 2);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await page.getByRole("button", { name: t("web.split.open") }).click();
  const dialog = page.getByRole("dialog", { name: t("web.split.title") });
  await expect(dialog.getByText(t("web.split.tooFew"))).toBeVisible();
  await expect(dialog.getByRole("button", { name: t("web.split.submit") })).toBeDisabled();
});
