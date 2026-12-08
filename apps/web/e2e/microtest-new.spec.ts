import { QUESTION_BANK } from "@microbeta/i18n";
import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

test("créer un micro-test complet : modèle, formats choisis, banque, ordre", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/corpus/nouveau`);

  // Un modèle de départ préremplit les questions et propose un titre.
  await page.getByTestId("starter-quick").click();
  await expect(page.getByTestId("draft-question")).toHaveCount(3);
  await expect(
    page.getByLabel(t("web.corpus.form.fields.title.label"), { exact: true }),
  ).toHaveValue("Avis rapide");

  await page
    .getByLabel(t("web.corpus.form.fields.title.label"), { exact: true })
    .fill("Réserver un trajet");
  await page
    .getByLabel(t("web.corpus.form.fields.instructions.label"), { exact: true })
    .fill("Réservez une place sur le trajet de demain matin.");

  // Une question à choix multiple, ajoutée sur place.
  await page.getByTestId("add-MULTI").click();
  const multi = page.getByTestId("draft-question").nth(3);
  await multi
    .getByLabel(t("web.questions.form.fields.prompt.label"), { exact: true })
    .fill("Qu'avez-vous comparé ?");
  await multi
    .getByLabel(t("web.questions.form.fields.options.item", { position: 1 }), { exact: true })
    .fill("Prix");
  await multi
    .getByLabel(t("web.questions.form.fields.options.item", { position: 2 }), { exact: true })
    .fill("Horaire");
  await multi.getByRole("button", { name: t("web.questions.form.fields.options.add") }).click();
  await multi
    .getByLabel(t("web.questions.form.fields.options.item", { position: 3 }), { exact: true })
    .fill("Avis");

  // Une question de la banque, puis on la remonte en première position.
  const nps = QUESTION_BANK.find((q) => q.id === "recommendation-nps")!;
  await page.getByRole("button", { name: t("web.microTestNew.questions.fromBank") }).click();
  await page
    .getByRole("button", { name: t("web.questionBank.insertLabel", { prompt: nps.prompt }) })
    .click();
  await expect(page.getByTestId("draft-question")).toHaveCount(5);
  for (let position = 5; position > 1; position--) {
    await page
      .getByRole("button", { name: t("web.microTestNew.questions.moveUp", { position }) })
      .click();
  }

  // On retire le texte libre du modèle.
  await page
    .getByRole("button", { name: t("web.microTestNew.questions.remove", { position: 4 }) })
    .click();
  await expect(page.getByTestId("draft-count")).toHaveText(
    t("web.microTestNew.questions.count", { count: 4, max: 15 }),
  );

  await page.getByRole("button", { name: t("web.microTestNew.submit") }).click();
  await expect(page).toHaveURL(new RegExp(`/app/campaigns/${campaign.id}/corpus$`));
  await expect(page.getByTestId("microtest-title")).toHaveText(["Réserver un trajet"]);

  const created = await prisma.microTest.findFirstOrThrow({
    where: { campaignId: campaign.id },
    select: {
      instructions: true,
      questions: {
        orderBy: { position: "asc" },
        select: { type: true, prompt: true, options: true },
      },
    },
  });
  expect(created.instructions).toBe("Réservez une place sur le trajet de demain matin.");
  expect(created.questions.map((q) => q.type)).toEqual(["SINGLE", "RATING", "YESNO", "MULTI"]);
  expect(created.questions[0]?.prompt).toBe(nps.prompt);
  expect(created.questions[3]).toEqual({
    type: "MULTI",
    prompt: "Qu'avez-vous comparé ?",
    options: ["Prix", "Horaire", "Avis"],
  });
});

test("une question incomplète est signalée sous son champ, rien n'est créé", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/corpus/nouveau`);
  await page
    .getByLabel(t("web.corpus.form.fields.title.label"), { exact: true })
    .fill("Inscription");
  await page.getByTestId("add-SINGLE").click();
  await page.getByRole("button", { name: t("web.microTestNew.submit") }).click();

  const question = page.getByTestId("draft-question").first();
  await expect(question.getByText(t("web.questions.form.errors.required"))).toBeVisible();
  expect(await prisma.microTest.count({ where: { campaignId: campaign.id } })).toBe(0);
});
