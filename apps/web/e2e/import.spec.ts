import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

const PLAN = [
  "Avez-vous trouvé le bouton d'inscription ?",
  "L'inscription était-elle rapide ?",
  "Qu'est-ce qui vous a gêné ?",
  "Avez-vous réussi à publier un trajet ?",
  "Le prix proposé vous semblait-il juste ?",
  "Recommanderiez-vous l'appli ?",
].join("\n");

test("importer un plan de test existant le range en micro-tests", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await page.getByRole("button", { name: t("web.import.open") }).click();
  const dialog = page.getByRole("dialog", { name: t("web.import.title") });

  // Sans fichier : refusé avant l'envoi.
  await dialog.getByRole("button", { name: t("web.import.submit") }).click();
  await expect(dialog.getByText(t("web.import.errors.noFile"))).toBeVisible();

  // Format non pris en charge : refusé par le serveur, avec quoi faire.
  await dialog.getByLabel(t("web.import.file.label")).setInputFiles({
    name: "plan.xls",
    mimeType: "application/vnd.ms-excel",
    buffer: Buffer.from("ancien format"),
  });
  await dialog.getByRole("button", { name: t("web.import.submit") }).click();
  await expect(dialog.getByText(t("web.import.errors.unsupported"))).toBeVisible();

  await dialog.getByLabel(t("web.import.file.label")).setInputFiles({
    name: "plan de test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(PLAN),
  });
  await dialog.getByRole("button", { name: t("web.import.submit") }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText(t("web.import.done", { count: 2 }))).toBeVisible();
  // Le fournisseur simulé reprend chaque ligne comme une question, dans l'ordre (packages/ai/src/fake.ts).
  await expect(page.getByTestId("microtest-title")).toHaveText(["Partie 1", "Partie 2"]);
  await page
    .getByTestId("microtest-questions")
    .first()
    .getByText(t("web.corpus.card.showQuestions"))
    .click();
  await expect(page.getByText("Avez-vous trouvé le bouton d'inscription ?")).toBeVisible();

  // Une opération IA, comptée dans le quota comme une génération.
  const usage = await prisma.aiUsage.findMany({ where: { campaignId: campaign.id } });
  expect(usage).toHaveLength(1);
  expect(usage[0]).toMatchObject({ userId: owner.id, kind: "GENERATE", model: "fake" });
});
