import { bankQuestion, t } from "@microbeta/i18n";
import type { Locator, Page } from "@playwright/test";
import { campaignWith, moveWithKeyboard, sendMicroTest } from "./support/data";
import { expect, test } from "./support/fixtures";

const prompts = (page: Page) => page.getByTestId("question-prompt").allTextContents();

/** Remplit la fenêtre de question ouverte. */
async function fillQuestion(
  dialog: Locator,
  { type, prompt, options }: { type?: string; prompt: string; options?: string[] },
) {
  if (type) {
    await dialog.getByLabel(t("web.questions.form.fields.type.label")).selectOption(type);
  }
  await dialog.getByLabel(t("web.questions.form.fields.prompt.label")).fill(prompt);
  for (const [index, option] of (options ?? []).entries()) {
    const field = dialog.getByLabel(
      t("web.questions.form.fields.options.item", { position: index + 1 }),
      { exact: true },
    );
    if ((await field.count()) === 0) {
      await dialog
        .getByRole("button", { name: t("web.questions.form.fields.options.add") })
        .click();
    }
    await field.fill(option);
  }
}

async function openMicroTest(page: Page, campaignId: string, microTestId: string) {
  await page.goto(`/app/campaigns/${campaignId}/corpus/${microTestId}`);
}

test("chaque type de question se crée", async ({ page, owner, prisma }) => {
  // Cinq questions créées l'une après l'autre (fenêtre + server action chacune) : ~27 s seul,
  // au-delà des 30 s par défaut quand toute la suite tourne en parallèle.
  test.slow();
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("link", { name: "Inscription" }).click();
  await expect(page).toHaveURL(new RegExp(`/corpus/${microTests[0]!.id}$`));

  const questions = [
    { type: "TEXT", prompt: "Qu'avez-vous pensé de l'inscription ?" },
    { type: "RATING", prompt: "Était-ce facile ?" },
    { type: "SINGLE", prompt: "Sur quel appareil ?", options: ["iPhone", "Android", "Ordinateur"] },
    { type: "MULTI", prompt: "Qu'est-ce qui vous a gêné ?", options: ["Lenteur", "Textes"] },
    { type: "YESNO", prompt: "Avez-vous terminé ?" },
  ];
  for (const question of questions) {
    await page.getByRole("button", { name: t("web.questions.add") }).click();
    const dialog = page.getByRole("dialog", { name: t("web.questions.form.addTitle") });
    await fillQuestion(dialog, question);
    await dialog.getByRole("button", { name: t("web.questions.form.submitAdd") }).click();
    await expect(dialog).toBeHidden();
  }

  await expect.poll(() => prompts(page)).toEqual(questions.map((q) => q.prompt));
  await expect(page.getByTestId("question-type")).toHaveText(
    questions.map((q) => t(`web.questionTypes.${q.type as "TEXT"}`)),
  );
  await expect(page.getByText("Ordinateur", { exact: true })).toBeVisible();

  const stored = await prisma.question.findMany({
    where: { microTestId: microTests[0]!.id },
    orderBy: { position: "asc" },
  });
  expect(stored.map((q) => [q.type, q.options])).toEqual([
    ["TEXT", null],
    ["RATING", null],
    ["SINGLE", ["iPhone", "Android", "Ordinateur"]],
    ["MULTI", ["Lenteur", "Textes"]],
    ["YESNO", null],
  ]);
});

test("un choix unique demande au moins 2 choix", async ({ page, owner, prisma }) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A"]);
  await openMicroTest(page, campaign.id, microTests[0]!.id);
  await page.getByRole("button", { name: t("web.questions.add") }).click();
  const dialog = page.getByRole("dialog");
  await fillQuestion(dialog, { type: "SINGLE", prompt: "Appareil ?", options: ["iPhone"] });
  await dialog.getByRole("button", { name: t("web.questions.form.submitAdd") }).click();

  await expect(
    dialog.getByText(t("web.questions.form.errors.tooFewOptions", { min: 2 })),
  ).toBeVisible();
  // La saisie est gardée.
  await expect(dialog.getByLabel(t("web.questions.form.fields.prompt.label"))).toHaveValue(
    "Appareil ?",
  );
  await expect(
    dialog.getByLabel(t("web.questions.form.fields.options.item", { position: 1 }), {
      exact: true,
    }),
  ).toHaveValue("iPhone");
  expect(await prisma.question.count({ where: { microTestId: microTests[0]!.id } })).toBe(0);
});

test("modifier et réordonner les questions", async ({ page, owner, prisma }) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A"]);
  const microTestId = microTests[0]!.id;
  await prisma.question.createMany({
    data: [
      { microTestId, position: 0, type: "TEXT", prompt: "Première" },
      {
        microTestId,
        position: 1,
        type: "SINGLE",
        prompt: "Appareil ?",
        options: ["iPhone", "Android"],
      },
      { microTestId, position: 2, type: "YESNO", prompt: "Troisième" },
    ],
  });
  await openMicroTest(page, campaign.id, microTestId);

  await page
    .getByRole("button", { name: t("web.questions.card.editLabel", { title: "Appareil ?" }) })
    .click();
  const dialog = page.getByRole("dialog", { name: t("web.questions.form.editTitle") });
  await fillQuestion(dialog, {
    prompt: "Sur quel appareil ?",
    options: ["iPhone", "Android", "Tablette"],
  });
  await dialog.getByLabel(t("web.questions.form.fields.required.label")).uncheck();
  await dialog.getByRole("button", { name: t("web.questions.form.submitEdit") }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Tablette", { exact: true })).toBeVisible();
  await expect(page.getByText(t("web.questions.card.optional"))).toBeVisible();

  await moveWithKeyboard(page, {
    handle: t("web.questions.card.move", { title: "Troisième" }),
    title: "Troisième",
    from: 3,
    to: 1,
    total: 3,
  });
  await expect
    .poll(async () =>
      (
        await prisma.question.findMany({ where: { microTestId }, orderBy: { position: "asc" } })
      ).map((q) => q.prompt),
    )
    .toEqual(["Troisième", "Première", "Sur quel appareil ?"]);
  await page.reload();
  await expect.poll(() => prompts(page)).toEqual(["Troisième", "Première", "Sur quel appareil ?"]);
});

test("une question type insérée est une copie modifiable", async ({ page, owner, prisma }) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A"]);
  await openMicroTest(page, campaign.id, microTests[0]!.id);
  const nps = bankQuestion("recommendation-nps")!;

  await page.getByRole("button", { name: t("web.questions.fromBank") }).click();
  const bank = page.getByRole("dialog", { name: t("web.questionBank.title") });
  await expect(
    bank.getByRole("heading", { name: t("web.questionBank.categories.recommendation") }),
  ).toBeVisible();
  await bank
    .getByRole("button", { name: t("web.questionBank.insertLabel", { prompt: nps.prompt }) })
    .click();
  await expect(bank).toBeHidden();
  await expect.poll(() => prompts(page)).toEqual([nps.prompt]);

  // On modifie la copie…
  // « Modifier « … » » : le bouton de la question (l'énoncé y est raccourci), pas « Modifier le micro-test ».
  await page.getByRole("button", { name: /^Modifier « / }).click();
  const dialog = page.getByRole("dialog", { name: t("web.questions.form.editTitle") });
  await fillQuestion(dialog, { prompt: "Recommanderiez-vous notre appli de covoiturage ?" });
  await dialog.getByRole("button", { name: t("web.questions.form.submitEdit") }).click();
  await expect(dialog).toBeHidden();

  // … et la banque propose toujours l'original.
  await page.getByRole("button", { name: t("web.questions.fromBank") }).click();
  await page
    .getByRole("button", { name: t("web.questionBank.insertLabel", { prompt: nps.prompt }) })
    .click();
  await expect
    .poll(() => prompts(page))
    .toEqual(["Recommanderiez-vous notre appli de covoiturage ?", nps.prompt]);
  const stored = await prisma.question.findMany({
    where: { microTestId: microTests[0]!.id },
    orderBy: { position: "asc" },
  });
  expect(stored.map((q) => q.options)).toEqual([[...nps.options!], [...nps.options!]]);
});

test("une question avec réponses : type verrouillé, suppression = archivage", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["A"]);
  const microTestId = microTests[0]!.id;
  const answered = await prisma.question.create({
    data: { microTestId, position: 0, type: "RATING", prompt: "Facile ?" },
  });
  await prisma.question.create({
    data: { microTestId, position: 1, type: "TEXT", prompt: "Sans réponse" },
  });
  const assignment = await sendMicroTest(prisma, campaign.id, microTestId);
  await prisma.answer.create({
    data: {
      assignmentId: assignment.id,
      questionId: answered.id,
      questionSnapshot: { type: "RATING", prompt: "Facile ?", options: null, version: 1 },
      value: 4,
      channel: "DISCORD",
    },
  });

  await openMicroTest(page, campaign.id, microTestId);
  await expect(page.getByText(t("web.questions.sentNotice"))).toBeVisible();
  await expect(page.getByText(t("web.questions.card.answersOne"))).toBeVisible();

  // Type verrouillé, énoncé modifiable : la version passe à 2 (micro-test déjà envoyé).
  await page
    .getByRole("button", { name: t("web.questions.card.editLabel", { title: "Facile ?" }) })
    .click();
  const dialog = page.getByRole("dialog", { name: t("web.questions.form.editTitle") });
  await expect(dialog.getByLabel(t("web.questions.form.fields.type.label"))).toBeDisabled();
  await fillQuestion(dialog, { prompt: "Était-ce facile ?" });
  await dialog.getByRole("button", { name: t("web.questions.form.submitEdit") }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(t("web.questions.card.version", { version: 2 }))).toBeVisible();

  // Sans réponse : effacée. Avec réponses : archivée.
  await page
    .getByRole("button", { name: t("web.questions.card.removeLabel", { title: "Sans réponse" }) })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("web.questions.remove.confirmDelete") })
    .click();
  await expect.poll(() => prompts(page)).toEqual(["Était-ce facile ?"]);

  await page
    .getByRole("button", {
      name: t("web.questions.card.removeLabel", { title: "Était-ce facile ?" }),
    })
    .click();
  const confirm = page.getByRole("dialog");
  await expect(confirm.getByText(t("web.questions.remove.archiveBody"))).toBeVisible();
  await confirm.getByRole("button", { name: t("web.questions.remove.confirmArchive") }).click();
  await expect(page.getByTestId("archived-questions").getByText("Était-ce facile ?")).toBeVisible();
  expect(
    (await prisma.question.findUniqueOrThrow({ where: { id: answered.id } })).archivedAt,
  ).not.toBeNull();
});
