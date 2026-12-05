import { FAKE_CORPUS } from "@microbeta/ai";
import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

test("générer le corpus avec l'IA crée un brouillon modifiable", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await page.getByRole("button", { name: t("web.generation.open") }).click();
  const dialog = page.getByRole("dialog", { name: t("web.generation.title") });
  // La description utilisée est rappelée.
  await expect(dialog.getByText(campaign.productDescription)).toBeVisible();
  await dialog.getByRole("button", { name: t("web.generation.submit") }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(t("web.generation.done", { count: FAKE_CORPUS.microTests.length })),
  ).toBeVisible();
  await expect(page.getByTestId("microtest-title")).toHaveText(
    FAKE_CORPUS.microTests.map((mt) => mt.title),
  );

  // Le brouillon s'ouvre dans l'éditeur de questions.
  await page.getByRole("link", { name: "Inscription" }).click();
  await expect(page.getByTestId("question-prompt")).toHaveText(
    FAKE_CORPUS.microTests[1]!.questions.map((q) => q.prompt),
  );

  const usage = await prisma.aiUsage.findFirstOrThrow({ where: { campaignId: campaign.id } });
  expect(usage).toMatchObject({ userId: owner.id, kind: "GENERATE", model: "fake" });
});

test("le bouton n'apparaît que sur un corpus vide", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Déjà là"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await expect(page.getByTestId("microtest-title")).toHaveText(["Déjà là"]);
  await expect(page.getByRole("button", { name: t("web.generation.open") })).toHaveCount(0);
});

test("le code envoyé au navigateur ne contient pas le client IA", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  const scripts: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response.url());
  });
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("button", { name: t("web.generation.open") }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  expect(scripts.length).toBeGreaterThan(0);
  for (const url of scripts) {
    const body = await (await page.request.get(url)).text();
    for (const marker of [
      "api.anthropic.com",
      "api.groq.com",
      "generativelanguage.googleapis.com",
      "ANTHROPIC_API_KEY",
      "GROQ_API_KEY",
      "GEMINI_API_KEY",
    ]) {
      expect(body, url).not.toContain(marker);
    }
  }
});
