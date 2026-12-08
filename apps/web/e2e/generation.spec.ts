import { FAKE_CORPUS } from "@microbeta/ai";
import { t } from "@microbeta/i18n";
import { campaignWith, sendMicroTest } from "./support/data";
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
  // La description utilisée est rappelée (repliée par défaut).
  await dialog.getByText(t("web.generation.source")).click();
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

test("les réglages du porteur guident la génération", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("button", { name: t("web.generation.open") }).click();
  const dialog = page.getByRole("dialog", { name: t("web.generation.title") });

  // Aucun type coché : refusé, avec le message sous le champ.
  for (const kind of ["TEXT", "RATING", "SINGLE", "MULTI", "YESNO"] as const) {
    await dialog.getByLabel(t(`web.questionTypes.${kind}`)).uncheck();
  }
  await dialog.getByRole("button", { name: t("web.generation.submit") }).click();
  await expect(dialog.getByText(t("web.generation.guidance.errors.noType"))).toBeVisible();

  // Consignes, 3 micro-tests, oui/non seulement, 8 minutes.
  await dialog.getByLabel(t("web.questionTypes.YESNO")).check();
  await dialog
    .getByLabel(t("web.generation.guidance.notes.label"))
    .fill("Concentrez-vous sur la réservation d'un trajet.");
  await dialog.getByLabel(t("web.generation.guidance.count.label")).selectOption("3");
  await dialog.getByLabel(t("web.generation.guidance.minutes.label")).fill("8");
  await dialog.getByRole("button", { name: t("web.generation.submit") }).click();

  await expect(dialog).toBeHidden();
  // Le fournisseur simulé respecte les réglages reçus dans le prompt (packages/ai/src/fake.ts).
  await expect(page.getByTestId("microtest-title")).toHaveText(["Étape 1", "Étape 2", "Étape 3"]);
  await expect(page.getByText("réservation d'un trajet").first()).toBeVisible();
  await expect(page.getByTestId("corpus-summary")).toHaveText(
    t("web.corpus.summary.many", { count: 3, total: 24 }),
  );
  const types = await prisma.question.findMany({
    where: { microTest: { campaignId: campaign.id } },
    select: { type: true },
  });
  expect(new Set(types.map((q) => q.type))).toEqual(new Set(["YESNO"]));
});

test("le bouton n'apparaît que sur un corpus vide", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Déjà là"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await expect(page.getByTestId("microtest-title")).toHaveText(["Déjà là"]);
  await expect(
    page.getByRole("button", { name: t("web.generation.open"), exact: true }),
  ).toHaveCount(0);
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

test("régénérer un corpus existant : confirmation, ancien envoyé archivé", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, [
    "Ancien envoyé",
    "Ancien jamais envoyé",
  ]);
  await sendMicroTest(prisma, campaign.id, microTests[0]!.id);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await page.getByRole("button", { name: t("web.generation.regenerate.open") }).click();
  const dialog = page.getByRole("dialog", { name: t("web.generation.regenerate.title") });
  await expect(
    dialog.getByText(t("web.generation.regenerate.warning", { count: 2 })),
  ).toBeVisible();
  const submit = dialog.getByRole("button", { name: t("web.generation.regenerate.submit") });
  // Rien ne part sans la confirmation.
  await expect(submit).toBeDisabled();
  await dialog.getByLabel(t("web.generation.regenerate.confirm")).check();
  await submit.click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(
      t("web.generation.regenerate.done", { count: FAKE_CORPUS.microTests.length, archived: 1 }),
    ),
  ).toBeVisible();
  await expect(page.getByTestId("microtest-title")).toHaveText(
    FAKE_CORPUS.microTests.map((mt) => mt.title),
  );
  await expect(page.getByTestId("archived-list")).toContainText("Ancien envoyé");
  await expect(page.getByTestId("archived-list")).not.toContainText("Ancien jamais envoyé");
});

test("générer un micro-test avec l'IA remplit le brouillon, à relire avant de créer", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus/nouveau`);

  await page.getByTestId("ai-panel").getByText(t("web.microTestNew.ai.title")).click();
  await page
    .getByLabel(t("web.generation.guidance.notes.label"))
    .fill("Le paiement d'une réservation.");
  await page.getByRole("button", { name: t("web.microTestNew.ai.submit") }).click();

  // Le fournisseur simulé cite la demande dans les consignes (packages/ai/src/fake.ts).
  await expect(page.getByLabel(t("web.corpus.form.fields.instructions.label"))).toHaveValue(
    /Le paiement d'une réservation\./,
  );
  await expect(page.getByTestId("draft-question")).toHaveCount(3);
  // Rien n'est enregistré avant « Créer le micro-test ».
  expect(await prisma.microTest.count({ where: { campaignId: campaign.id } })).toBe(1);

  await page.getByRole("button", { name: t("web.microTestNew.submit") }).click();
  await expect(page).toHaveURL(new RegExp(`/app/campaigns/${campaign.id}/corpus$`));
  await expect(page.getByTestId("microtest-title")).toHaveCount(2);
  expect(await prisma.aiUsage.count({ where: { campaignId: campaign.id } })).toBe(1);
});
